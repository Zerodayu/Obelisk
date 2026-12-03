import type { Column, FormLayout, SignatureSlot } from "../types";

// NOTE: Source labels use cross-reference annotations; existing payload paths stay intact.
const PROGRAM_SOURCE = "↪ F01";
const CURRICULUM_SOURCE = "↪ F03";
const CALENDAR_SOURCE = "↪ F05";
const REGISTRY_SOURCE = "↪ F06";
const RAW_CLO_SOURCE = "↪ F08";
const COURSE_SOURCE = "↪ F23";
const PORTFOLIO_ROADMAP_SOURCE = "↪ F04";
const PORTFOLIO_SOURCE = "↪ F11";
const CAPSTONE_SOURCE = "↪ F12";
const OJT_SOURCE = "↪ F10";
const OJT_SUMMARY_SOURCE = "↪ F13";
const MID_CYCLE_SOURCE = "↪ F14";
const COHORT_SOURCE = "↪ F26";
const CLO_SUMMARY_SOURCE = "↪ F18";
const CQI_SOURCE = "↪ F28";
const PAC_VALIDATION_SOURCE = "↪ F37";
const PEO_REPORT_SOURCE = "↪ F36";
const PLO_SUMMARY_SOURCE = "↪ F25";

const RUBRIC_LEVEL_ROWS = [
	{ level: "Exceptional", score: "9–10", percentage: "85–100%" },
	{ level: "Proficient", score: "7–8", percentage: "70–84%" },
	{ level: "Basic", score: "6", percentage: "60%" },
	{ level: "Below Basic", score: "≤5", percentage: "Below 60%" },
];

const RUBRIC_LEVEL_COLUMNS: Column[] = [
	{ key: "level", label: "Performance Level", readOnly: true },
	{ key: "score", label: "Score", readOnly: true },
	{ key: "percentage", label: "Percentage", readOnly: true },
];

const CURRICULUM_INTERPRETATION_ROWS = [
	{ mean: "4.50–5.00", interpretation: "Highly Responsive" },
	{ mean: "3.50–4.49", interpretation: "Responsive" },
	{ mean: "2.50–3.49", interpretation: "Moderately Responsive" },
	{ mean: "1.50–2.49", interpretation: "Needs Major Improvement" },
	{ mean: "1.00–1.49", interpretation: "Not Responsive" },
];

const OJT_RATING_ROWS = [
	{ rating: "5", meaning: "Outstanding" },
	{ rating: "4", meaning: "Exceeds" },
	{ rating: "3", meaning: "Meets (Satisfactory)" },
	{ rating: "2", meaning: "Developing" },
	{ rating: "1", meaning: "Below" },
	{ rating: "N/A", meaning: "Not observed" },
];

const PORTFOLIO_SIGNATURES: SignatureSlot[] = [
	{
		role: "Assessor 1 (Faculty)",
		nameKey: "header.assessor1",
		designationKey: "signatures.assessor1.designation",
		dateKey: "signatures.assessor1.date",
	},
	{
		role: "Assessor 2 (Faculty)",
		nameKey: "header.assessor2",
		designationKey: "signatures.assessor2.designation",
		dateKey: "signatures.assessor2.date",
	},
	{
		role: "Industry Assessor (required)",
		nameKey: "header.industryAssessor",
		designationKey: "signatures.industryAssessor.designation",
		dateKey: "signatures.industryAssessor.date",
	},
];

const CAPSTONE_SIGNATURES: SignatureSlot[] = [
	{
		role: "Panel Chair",
		nameKey: "header.chair",
		designationKey: "signatures.panelChair.designation",
		dateKey: "signatures.panelChair.date",
	},
	{
		role: "Panel Member 2",
		nameKey: "header.member2",
		designationKey: "signatures.panelMember2.designation",
		dateKey: "signatures.panelMember2.date",
	},
	{
		role: "Industry Assessor (required)",
		nameKey: "header.industryAssessor",
		designationKey: "signatures.industryAssessor.designation",
		dateKey: "signatures.industryAssessor.date",
	},
];

// shortcut: ingest-backed rows cannot be populated from formData; the generic view stays empty until an ingest resolver is wired.
/** Per-Student CLO Raw Data Sheet (Course Level). */
export const cloRawDataLayout: FormLayout = {
	title: "Per-Student CLO Raw Data Sheet (Course Level)",
	metadata: [
		{ label: "Phase", value: "DO" },
		{ label: "Evidence", value: "Direct" },
		{
			label: "Deadline",
			value: "Ongoing Weeks 1–18 (Prelim 1–6, Midterm 7–12, Finals 13–18)",
		},
		{ label: "Retention", value: "5 years" },
	],
	approval: "Program Chair receipt only.",
	purpose:
		"Record the canonical course, assessment and per-student CLO score data used by mid-cycle attainment, the Course Assessment Report and at-risk monitoring. At-Risk students are reported to the Program Chair within 5 working days.",
	sections: [
		{
			title: "1. Course and Assessment Information",
			description:
				"The submission stores an empty form payload. Its class section, term and captured scores live in ingest tables, so these manual fields and all raw rows are read-only and empty in the generic form view.",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "course.courseTitle",
							label: "Course Title",
							readOnly: true,
							source: COURSE_SOURCE,
						},
						{
							key: "course.courseCode",
							label: "Course Code",
							readOnly: true,
							source: COURSE_SOURCE,
						},
						{
							key: "course.academicYear",
							label: "Academic Year",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{ key: "course.semester", label: "Semester", readOnly: true },
						{ key: "course.period", label: "Period", readOnly: true },
						{ key: "course.section", label: "Section", readOnly: true },
						{ key: "course.faculty", label: "Faculty", readOnly: true },
						{
							key: "course.assessmentDate",
							label: "Date of Assessment",
							format: "date",
							readOnly: true,
						},
					],
				},
			],
		},
		{
			title:
				"2. Assessment-to-CLO Mapping *(canonical source of the assessment list; carried to F14 §1.1 and F23 §2)*",
			description:
				"Canonical assessment list carried to Mid-Cycle CLO Attainment and the Course Assessment Report. Add one row per assessment task.",
			blocks: [
				{
					type: "table",
					table: {
						path: "assessmentMapping",
						columns: [
							{
								key: "assessmentTitle",
								label: "Assessment Title",
								readOnly: true,
							},
							{
								key: "type",
								label: "Type",
								options: [
									"Quiz",
									"Exam",
									"Rubric Output",
									"Performance Task",
									"Portfolio Check-in",
								],
								readOnly: true,
							},
							{ key: "maxScore", label: "Max Score", readOnly: true },
							{
								key: "closMeasured",
								label: "CLO(s) Measured",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "bloomsLevelAndIpd",
								label: "Bloom's Level & I-P-D",
								readOnly: true,
								source: CURRICULUM_SOURCE,
							},
						],
						emptyText:
							"No assessment rows in the generic payload; read them from the ingest tables.",
					},
				},
			],
		},
		{
			title:
				"3. Student CLO Attainment Records (At-Risk = below 70% on any CLO)",
			description:
				"At-Risk means below 70% on any CLO. Record the action taken and whether the student was reported to the Program Chair.",
			blocks: [
				{
					type: "table",
					table: {
						path: "studentRecords",
						columns: [
							{ key: "studentName", label: "Student Name", readOnly: true },
							{ key: "studentId", label: "Student ID", readOnly: true },
							{
								key: "yearLevelCohort",
								label: "Year Level / Cohort",
								options: ["Y1", "Y2", "Y3", "Y4"],
								readOnly: true,
							},
							{
								key: "clo1Pct",
								label: "CLO1 (%)",
								format: "percent",
								readOnly: true,
							},
							{
								key: "clo2Pct",
								label: "CLO2 (%)",
								format: "percent",
								readOnly: true,
							},
							{
								key: "clo3Pct",
								label: "CLO3 (%)",
								format: "percent",
								readOnly: true,
							},
							{
								key: "clo4Pct",
								label: "CLO4 (%)",
								format: "percent",
								readOnly: true,
							},
							{
								key: "atRiskStatus",
								label: "At-Risk Status",
								options: ["Not At-Risk", "At-Risk"],
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "reportedToPc",
								label: "Reported to PC",
								format: "yesNo",
								readOnly: true,
							},
							{
								key: "action",
								label: "Action",
								multiline: true,
								readOnly: true,
							},
						],
						filedColumns: [
							{
								key: "student",
								label: "Student Name / ID",
								joinKeys: ["studentName", "studentId"],
							},
							{ key: "yearLevelCohort", label: "Year Level / Cohort" },
							{ key: "clo1Pct", label: "CLO1 (%)", format: "percent" },
							{ key: "clo2Pct", label: "CLO2 (%)", format: "percent" },
							{ key: "clo3Pct", label: "CLO3 (%)", format: "percent" },
							{ key: "clo4Pct", label: "CLO4 (%)", format: "percent" },
							{
								key: "risk",
								label: "At-Risk Status & Action",
								joinKeys: ["atRiskStatus", "reportedToPc", "action"],
								joinWith: " · ",
							},
						],
						emptyText:
							"No raw student rows in the generic payload; scores are read-only ingest data.",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "atRiskStudentCount",
							label: "No. of At-Risk Students",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "dateReportedToPc",
							label: "Date Reported to Program Chair",
							format: "date",
							readOnly: true,
						},
						{
							key: "interventionInitiated",
							label: "Intervention Initiated",
							format: "yesNo",
							readOnly: true,
						},
						{
							key: "facultyNotes",
							label:
								"Faculty Notes (patterns, concerns, intervention strategy)",
							multiline: true,
							readOnly: true,
						},
					],
				},
				{
					type: "checklist",
					items: [
						{
							key: "dataCompleteness.atLeast60PercentComplete",
							label: "At least 60% of students have complete records.",
						},
						{
							key: "dataCompleteness.notMet",
							label: "Not met; recovery plan filed with AQAU.",
						},
					],
				},
				{ type: "note", text: "Certification" },
			],
			signatures: [
				{
					role: "Prepared by (Faculty)",
					nameKey: "signatures.faculty.name",
					designationKey: "signatures.faculty.designation",
					dateKey: "signatures.faculty.date",
				},
				{
					role: "Received by (Program Chair)",
					nameKey: "signatures.programChair.name",
					designationKey: "signatures.programChair.designation",
					dateKey: "signatures.programChair.date",
				},
			],
		},
	],
};

/** Curriculum Evaluation Results Summary. */
export const curriculumEvaluationSummaryLayout: FormLayout = {
	title: "Curriculum Evaluation Results Summary",
	metadata: [
		{ label: "Phase", value: "CHECK" },
		{ label: "Evidence", value: "Consolidated Curriculum Evaluation Report" },
		{ label: "Deadline", value: "Per curriculum review cycle" },
		{ label: "Retention", value: "5 years" },
	],
	approval:
		"Signature block stops at Dean / Authorized Reviewer, but the form is routed and submitted to VPAA.",
	purpose:
		"Consolidate curriculum evaluator and PAC results by domain, preserve strengths and gaps, analyze variance and consensus, and record the curriculum recommendation, action matrix and required next steps.",
	sections: [
		{
			title: "1. Program and Evaluation Details",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.program",
							label: "Program",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{ key: "header.programCode", label: "Program Code" },
						{
							key: "header.curriculumVersion",
							label: "Curriculum Version",
							readOnly: true,
							source: CURRICULUM_SOURCE,
						},
						{ key: "header.curriculumYear", label: "Year" },
						{
							key: "header.collegeDepartment",
							label: "College / Department",
							readOnly: true,
							source: CALENDAR_SOURCE,
						},
						{
							key: "header.evaluationDates",
							label: "Evaluation Date(s)",
							multiline: true,
						},
						{
							key: "header.deliberationDate",
							label: "Deliberation Date",
							format: "date",
						},
						{ key: "header.revisionNumber", label: "Revision No." },
						{
							key: "header.revisionDate",
							label: "Revision Date",
							format: "date",
						},
						{
							key: "header.evaluatorCount",
							label: "No. of Evaluators",
							readOnly: true,
							source: PAC_VALIDATION_SOURCE,
						},
						{
							key: "header.pacMemberCount",
							label: "No. of PAC Members",
							readOnly: true,
							source: PAC_VALIDATION_SOURCE,
						},
						{
							key: "header.evaluationType",
							label: "Type",
							options: [
								"Initial",
								"Periodic",
								"Major Revision",
								"Minor Revision",
							],
						},
						{ key: "header.preparedBy", label: "Prepared by" },
						{
							key: "header.notedApprovedBy",
							label: "Noted–Approved by",
						},
					],
				},
			],
		},
		{
			title: "2. Consolidation Instructions",
			blocks: [
				{
					type: "note",
					text: "Compute the mean per criterion excluding N/A, then domain means; consolidate recurring comments, perform variance analysis, and complete the action matrix.",
				},
			],
		},
		{
			title: "3. Consolidated Domain Results",
			description:
				"Domains 1–7 contain 5, 7, 5, 6, 5, 5 and 5 criteria respectively; the overall total is 38. Mean and valid-response counts are computed from the evaluations.",
			blocks: [
				{
					type: "table",
					table: {
						path: "domainResults",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add domain result",
						staticRows: [
							{
								evaluationDomain:
									"1. Program Purpose, Relevance, Stakeholder Needs",
								criterionCount: 5,
							},
							{
								evaluationDomain: "2. Curriculum Content and Structure",
								criterionCount: 7,
							},
							{
								evaluationDomain: "3. OBE, Outcomes, Curriculum Mapping",
								criterionCount: 5,
							},
							{
								evaluationDomain: "4. Industry, Profession, Employability",
								criterionCount: 6,
							},
							{
								evaluationDomain:
									"5. Future-Ready, Global, Societal Responsiveness",
								criterionCount: 5,
							},
							{
								evaluationDomain: "6. Feasibility and Implementation Readiness",
								criterionCount: 5,
							},
							{
								evaluationDomain:
									"7. Quality Assurance and Continuous Improvement",
								criterionCount: 5,
							},
							{ evaluationDomain: "OVERALL", criterionCount: 38 },
						],
						columns: [
							{
								key: "evaluationDomain",
								label: "Evaluation Domain",
								options: [
									"1. Program Purpose, Relevance, Stakeholder Needs",
									"2. Curriculum Content and Structure",
									"3. OBE, Outcomes, Curriculum Mapping",
									"4. Industry, Profession, Employability",
									"5. Future-Ready, Global, Societal Responsiveness",
									"6. Feasibility and Implementation Readiness",
									"7. Quality Assurance and Continuous Improvement",
									"OVERALL",
								],
								source: "↪ F09",
							},
							{
								key: "criterionCount",
								label: "No. of Criteria",
								readOnly: true,
								source: "↪ F09",
							},
							{
								key: "meanRating",
								label: "Mean Rating",
								readOnly: true,
								source: "↪ F09",
							},
							{
								key: "validResponses",
								label: "Valid Responses",
								readOnly: true,
								source: "↪ F09",
							},
							{
								key: "keyFinding",
								label: "Key Finding / Concern",
								multiline: true,
							},
							{
								key: "priority",
								label: "Priority",
								options: ["High", "Medium", "Low"],
							},
						],
						filedColumns: [
							{ key: "evaluationDomain", label: "Evaluation Domain" },
							{ key: "criterionCount", label: "No. of Criteria" },
							{ key: "meanRating", label: "Mean Rating" },
							{ key: "validResponses", label: "Valid Responses" },
							{ key: "keyFinding", label: "Key Finding / Concern" },
							{ key: "priority", label: "Priority (☐High ☐Medium ☐Low)" },
						],
						emptyText: "No consolidated domain results filed",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "overall.meanRating",
							label: "Overall Mean (out of 5.00)",
							readOnly: true,
							source: "↪ F09",
						},
						{
							key: "overall.percentOfMaximum",
							label: "Overall % of Maximum",
							format: "percent",
							readOnly: true,
							source: "↪ F09",
						},
						{
							key: "overall.keyFinding",
							label: "Overall Key Finding / Concern",
							multiline: true,
						},
						{
							key: "overall.priority",
							label: "Overall Priority",
							options: ["High", "Medium", "Low"],
						},
					],
				},
			],
		},
		{
			title: "4. Interpretation Guide",
			blocks: [
				{
					type: "table",
					table: {
						staticRows: CURRICULUM_INTERPRETATION_ROWS,
						columns: [
							{ key: "mean", label: "Mean", readOnly: true },
							{
								key: "interpretation",
								label: "Interpretation",
								readOnly: true,
							},
						],
					},
				},
			],
		},
		{
			title: "5. Consolidated Strengths",
			blocks: [
				{
					type: "table",
					table: {
						path: "strengths",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add strength",
						columns: [
							{
								key: "priority",
								label: "Priority",
								options: ["High", "Medium", "Low"],
							},
							{ key: "strength", label: "Strength", multiline: true },
							{ key: "relatedDomain", label: "Related Domain / Component" },
							{
								key: "evidenceComment",
								label: "Evidence / Comment",
								multiline: true,
							},
							{ key: "pattern", label: "Pattern", multiline: true },
							{ key: "implication", label: "Implication", multiline: true },
						],
						emptyText: "No consolidated strengths filed",
					},
				},
			],
		},
		{
			title: "6. Consolidated Gaps",
			blocks: [
				{
					type: "table",
					table: {
						path: "gaps",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add gap",
						columns: [
							{
								key: "priority",
								label: "Priority",
								options: ["High", "Medium", "Low"],
							},
							{ key: "gapConcern", label: "Gap / Concern", multiline: true },
							{ key: "domainCourse", label: "Domain / Course" },
							{
								key: "evidenceComment",
								label: "Evidence / Comment",
								multiline: true,
							},
							{ key: "pattern", label: "Pattern", multiline: true },
							{
								key: "meanRating",
								label: "Mean Rating",
								readOnly: true,
								source: "↪ F09",
							},
							{
								key: "priorityLevel",
								label: "Priority Level",
								options: ["H", "M", "L"],
							},
							{ key: "followUp", label: "Follow-up", multiline: true },
						],
						emptyText: "No consolidated gaps filed",
					},
				},
			],
		},
		{
			title: "7. Curriculum Action Matrix",
			blocks: [
				{
					type: "table",
					table: {
						path: "actionMatrix",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add curriculum action",
						columns: [
							{
								key: "action",
								label: "Action",
								options: [
									"Retain",
									"Enhance",
									"Add",
									"Reduce",
									"Remove",
									"Resequence",
								],
							},
							{ key: "courseComponent", label: "Course / Component" },
							{ key: "currentIssue", label: "Current Issue", multiline: true },
							{
								key: "evidenceRationale",
								label: "Evidence / Rationale",
								multiline: true,
							},
							{
								key: "recommendedRevision",
								label: "Recommended Revision",
								multiline: true,
							},
							{
								key: "priority",
								label: "Priority",
								options: ["H", "M", "L"],
							},
							{
								key: "responsibleUnitTarget",
								label: "Responsible Unit / Target",
								multiline: true,
							},
						],
						emptyText: "No curriculum actions recorded",
					},
				},
			],
		},
		{
			title: "8. PAC Priority Questions",
			blocks: [
				{
					type: "table",
					table: {
						path: "pacPriorityQuestions",
						editable: true,
						addable: true,
						removable: true,
						maxRows: 6,
						addLabel: "Add PAC question",
						staticRows: [
							{
								question: "Competencies or knowledge areas to strengthen",
							},
							{
								question: "Outdated, duplicated or unnecessary courses/topics",
							},
							{
								question: "Emerging technologies, standards, certifications",
							},
							{ question: "Practical learning to add or strengthen" },
							{
								question: "Employer-expected competencies not addressed",
							},
							{ question: "Priority changes for next cycle" },
						],
						columns: [
							{
								key: "question",
								label: "PAC Question",
								options: [
									"Competencies or knowledge areas to strengthen",
									"Outdated, duplicated or unnecessary courses/topics",
									"Emerging technologies, standards, certifications",
									"Practical learning to add or strengthen",
									"Employer-expected competencies not addressed",
									"Priority changes for next cycle",
								],
							},
							{
								key: "response",
								label: "Consolidated Response / Evidence",
								multiline: true,
							},
							{
								key: "proposedAction",
								label: "Proposed Action",
								multiline: true,
							},
						],
						emptyText: "No PAC priority questions answered",
					},
				},
			],
		},
		{
			title: "9. Variance / Consensus Analysis",
			blocks: [
				{
					type: "table",
					table: {
						path: "varianceAnalysis",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add variance issue",
						columns: [
							{ key: "issueCriterion", label: "Issue / Criterion" },
							{
								key: "ratingRange",
								label: "Rating Range",
								readOnly: true,
								source: "↪ F09",
							},
							{
								key: "natureOfDifference",
								label: "Nature of Difference",
								multiline: true,
							},
							{
								key: "pacDeliberation",
								label: "PAC Deliberation / Evidence",
								multiline: true,
							},
							{
								key: "consensusAction",
								label: "Consensus / Action",
								multiline: true,
							},
						],
						emptyText: "No variance or consensus analysis filed",
					},
				},
			],
		},
		{
			title: "10. Overall Curriculum Recommendation",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "recommendation.decision",
							label: "Recommendation",
							options: [
								"Retain / Continue",
								"Retain with Enhancements",
								"Revise",
								"Major Revision",
								"Further Review",
							],
						},
						{
							key: "recommendation.basisConditions",
							label: "Basis / Conditions",
							multiline: true,
						},
						{
							key: "recommendation.overallRationale",
							label: "Overall Rationale",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "11. Required Next Steps",
			blocks: [
				{
					type: "table",
					table: {
						path: "nextSteps",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add next step",
						columns: [
							{ key: "number", label: "#" },
							{
								key: "actionRequired",
								label: "Action Required",
								multiline: true,
							},
							{ key: "output", label: "Output", multiline: true },
							{
								key: "responsible",
								label: "Responsible Person / Office",
								multiline: true,
							},
							{ key: "targetDate", label: "Target Date", format: "date" },
							{ key: "status", label: "Status" },
						],
						emptyText: "No next steps recorded",
					},
				},
			],
		},
		{
			title: "12. Certification of Consolidated Results",
			signatures: [
				{
					role: "Prepared / Consolidated by",
					nameKey: "header.preparedBy",
					designationKey: "signatures.preparedBy.designation",
					dateKey: "signatures.preparedBy.date",
				},
				{
					role: "PAC Chair / Representative",
					nameKey: "signatures.pacChair.name",
					designationKey: "signatures.pacChair.designation",
					dateKey: "signatures.pacChair.date",
				},
				{
					role: "Program Head / Coordinator",
					nameKey: "signatures.programHead.name",
					designationKey: "signatures.programHead.designation",
					dateKey: "signatures.programHead.date",
				},
				{
					role: "Dean / Authorized Reviewer",
					nameKey: "header.notedApprovedBy",
					designationKey: "signatures.dean.designation",
					dateKey: "signatures.dean.date",
				},
			],
		},
	],
};

/** OJT / Internship Supervisor Evaluation (PLO-Mapped Competencies). */
export const ojtSupervisorEvaluationLayout: FormLayout = {
	title: "OJT / Internship Supervisor Evaluation (PLO-Mapped Competencies)",
	metadata: [
		{ label: "Phase", value: "CHECK" },
		{ label: "Evidence", value: "Direct" },
		{ label: "Deadline", value: "End of OJT period" },
		{ label: "Retention", value: "5 years" },
	],
	approval: 'Program Chair ("Noted by").',
	purpose:
		"Record a partner supervisor's rating of each intern's PLO-mapped competencies, compute student OJT PLO attainment, and provide the canonical intern ratings consolidated in the Cohort OJT Satisfactory Rate Summary.",
	sections: [
		{
			title: "Section A: Instructions to Supervisor",
			blocks: [
				{
					type: "note",
					text: "Complete one form per intern; tick one rating per competency. Use N/A only when the competency was not observed. Comment on every rating of 1 or 2.",
				},
			],
		},
		{
			title: "Section B: Supervisor and Intern Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{ key: "header.partnerInstitution", label: "Partner Institution" },
						{ key: "header.partnerAddress", label: "Address", multiline: true },
						{ key: "header.supervisorName", label: "Supervisor" },
						{ key: "header.supervisorPosition", label: "Position" },
						{
							key: "header.supervisorDepartmentUnit",
							label: "Department / Unit",
						},
						{
							key: "header.program",
							label: "Program of Intern",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{
							key: "header.internName",
							label: "Intern Name",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "header.studentId",
							label: "Student ID",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{ key: "header.semester", label: "Semester" },
						{
							key: "header.schoolYear",
							label: "SY / Academic Year",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{ key: "header.internshipLength", label: "Length of Internship" },
						{
							key: "header.internsSupervisedCount",
							label: "No. of JMCFI Interns Supervised",
						},
						{
							key: "header.dateAccomplished",
							label: "Date Accomplished",
							format: "date",
						},
						{
							key: "header.institutionType",
							label: "Type",
							options: [
								"Private",
								"Government/LGU",
								"Hospital",
								"Educational",
								"NGO/Cooperative",
								"Other",
							],
						},
					],
				},
			],
		},
		{
			title: "Section C: PLO-Mapped Competency Ratings",
			description:
				"Rate the observable behaviour for each PLO-mapped competency. One tick per row; N/A means unobserved.",
			blocks: [
				{
					type: "table",
					table: {
						title: "Rating Scale",
						staticRows: OJT_RATING_ROWS,
						columns: [
							{ key: "rating", label: "Rating", readOnly: true },
							{ key: "meaning", label: "Meaning", readOnly: true },
						],
					},
				},
				{
					type: "table",
					table: {
						path: "competencyRatings",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add competency",
						columns: [
							{ key: "number", label: "No." },
							{
								key: "ploCode",
								label: "PLO Code",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "competency",
								label: 'Competency ("The intern…")',
								multiline: true,
							},
							{
								key: "rating",
								label: "Rating",
								options: ["5", "4", "3", "2", "1", "N/A"],
							},
						],
						filedColumns: [
							{ key: "number", label: "No." },
							{ key: "ploCode", label: "PLO Code" },
							{ key: "competency", label: 'Competency ("The intern…")' },
							{
								key: "rating5",
								label: "5",
								valueKey: "rating",
								checkedValue: "5",
								format: "yesNo",
								readOnly: true,
							},
							{
								key: "rating4",
								label: "4",
								valueKey: "rating",
								checkedValue: "4",
								format: "yesNo",
								readOnly: true,
							},
							{
								key: "rating3",
								label: "3",
								valueKey: "rating",
								checkedValue: "3",
								format: "yesNo",
								readOnly: true,
							},
							{
								key: "rating2",
								label: "2",
								valueKey: "rating",
								checkedValue: "2",
								format: "yesNo",
								readOnly: true,
							},
							{
								key: "rating1",
								label: "1",
								valueKey: "rating",
								checkedValue: "1",
								format: "yesNo",
								readOnly: true,
							},
							{
								key: "ratingNA",
								label: "N/A",
								valueKey: "rating",
								checkedValue: "N/A",
								format: "yesNo",
								readOnly: true,
							},
						],
						emptyText: "No competency ratings filed",
					},
				},
			],
		},
		{
			title: "Section D: Computation, Formula 11A (Coordinator only)",
			description:
				"Student OJT PLO Attainment (%) = sum of ratings ÷ (rated competencies × 5) × 100. Exclude N/A from the rated count.",
			blocks: [
				{
					type: "table",
					table: {
						path: "ploComputation",
						columns: [
							{ key: "number", label: "No.", readOnly: true },
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "competencyRatings",
								label: "Ratings of Its Competencies",
								readOnly: true,
								source: OJT_SOURCE,
							},
							{
								key: "sum",
								label: "Sum",
								readOnly: true,
								source: OJT_SOURCE,
							},
							{
								key: "ratedCount",
								label: "No. Rated",
								readOnly: true,
								source: OJT_SOURCE,
							},
							{
								key: "attainmentPct",
								label: "PLO Att (%)",
								format: "percent",
								readOnly: true,
								source: OJT_SOURCE,
							},
							{
								key: "allAtLeast3",
								label: "All ≥3?",
								format: "yesNo",
								readOnly: true,
								source: OJT_SOURCE,
							},
							{
								key: "computed",
								label: "Computed?",
								format: "yesNo",
								readOnly: true,
								source: OJT_SOURCE,
							},
						],
						filedColumns: [
							{ key: "number", label: "No." },
							{ key: "ploCode", label: "PLO and Ratings of Its Competencies" },
							{ key: "sum", label: "Sum" },
							{ key: "ratedCount", label: "No. Rated" },
							{ key: "attainmentPct", label: "PLO Att (%)", format: "percent" },
							{ key: "allAtLeast3", label: "All ≥3?", format: "yesNo" },
							{ key: "computed", label: "Computed?", format: "yesNo" },
						],
						emptyText: "No coordinator computation filed",
					},
				},
				{
					type: "note",
					text: `Computed PLO attainment is carried to ${OJT_SUMMARY_SOURCE} and ${PEO_REPORT_SOURCE}.`,
				},
			],
		},
		{
			title: "Section E: Comments",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "comments.strengths",
							label: "1. Strengths",
							multiline: true,
						},
						{
							key: "comments.areasForImprovement",
							label: "2. Areas for Improvement",
							multiline: true,
						},
						{
							key: "comments.overallAssessment",
							label: "3. Overall Assessment",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "Section F: Certification",
			signatures: [
				{
					role: "Evaluated by (Partner Supervisor)",
					nameKey: "header.supervisorName",
					designationKey: "header.supervisorPosition",
					dateKey: "signatures.supervisor.date",
				},
				{
					role: "Received and computed by (OJT Coordinator)",
					nameKey: "signatures.ojtCoordinator.name",
					designationKey: "signatures.ojtCoordinator.designation",
					dateKey: "signatures.ojtCoordinator.date",
				},
				{
					role: "Noted by (Program Chair)",
					nameKey: "signatures.programChair.name",
					designationKey: "signatures.programChair.designation",
					dateKey: "signatures.programChair.date",
				},
			],
		},
	],
};

// shortcut: the legacy payload lacks PLO, level and overall fields; keep those manual-only descriptors read-only until the backend stores them.
/** Portfolio and Assessment Records with CLO Evidence. */
export const portfolioAssessmentRecordLayout: FormLayout = {
	title: "Portfolio and Assessment Records with CLO Evidence",
	metadata: [
		{ label: "Phase", value: "CHECK" },
		{ label: "Evidence", value: "Direct" },
		{ label: "Deadline", value: "Per assessment event" },
		{ label: "Retention", value: "5 years" },
	],
	approval: "Assessor sign-off only; no Dean or VPAA.",
	purpose:
		"Record the portfolio assessment event, assessor panel, rubric scores, consensus and CLO attainment evidence for one student. Rubric criteria and mappings come from the Portfolio Roadmap and Rubric Standards.",
	sections: [
		{
			title: "1. Assessment Event Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.program",
							label: "Program",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{
							key: "header.yearLevelCohort",
							label: "Year Level",
							options: ["Y1", "Y2", "Y3", "Y4"],
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "header.portfolioEvent",
							label: "Event",
							options: ["Check-in", "Formal Review", "Capstone Exhibition"],
						},
						{
							key: "header.assessmentDate",
							label: "Date",
							format: "date",
						},
						{ key: "header.semester", label: "Semester" },
						{
							key: "header.academicYear",
							label: "Academic Year",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{
							key: "header.portfolioMilestone",
							label: "Portfolio Milestone",
							readOnly: true,
							source: PORTFOLIO_ROADMAP_SOURCE,
						},
						{
							key: "header.cloEvidence",
							label: "CLO(s) Evidenced",
							readOnly: true,
							source: PORTFOLIO_ROADMAP_SOURCE,
						},
					],
				},
			],
		},
		{
			title: "2. Assessor Panel",
			blocks: [
				{
					type: "fields",
					fields: [
						{ key: "header.assessor1", label: "Assessor 1 (Faculty)" },
						{ key: "header.assessor2", label: "Assessor 2 (Faculty)" },
						{
							key: "header.studentName",
							label: "Student Name",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "header.studentId",
							label: "Student ID",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "header.industryAssessor",
							label:
								"Industry Assessor (required for Year 3 review and Year 4 capstone)",
							readOnly: true,
							source: REGISTRY_SOURCE,
						},
						{ key: "header.additionalPanelist", label: "Additional Panelist" },
					],
				},
			],
		},
		{
			title: "3. Rubric Scoring Record (CLO % = score ÷ 10 × 100)",
			description:
				"CLO Attainment (%) = consensus score ÷ 10 × 100. The manual uses a 10-point rubric; consensus may be an average or a panel-agreed score.",
			blocks: [
				{
					type: "table",
					table: {
						title: "Rubric Scale",
						staticRows: RUBRIC_LEVEL_ROWS,
						columns: RUBRIC_LEVEL_COLUMNS,
					},
				},
				{
					type: "table",
					table: {
						path: "criteriaRows",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add rubric criterion",
						columns: [
							{
								key: "criterionNumber",
								label: "#",
								readOnly: true,
								source: PORTFOLIO_SOURCE,
							},
							{
								key: "criterionName",
								label: "Rubric Criterion",
								source: PORTFOLIO_ROADMAP_SOURCE,
							},
							{
								key: "cloCode",
								label: "CLO",
								source: PORTFOLIO_ROADMAP_SOURCE,
							},
							{
								key: "cloDescription",
								label: "CLO Statement",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: CURRICULUM_SOURCE,
							},
							{
								key: "maxScore",
								label: "Max Score",
								source: PORTFOLIO_ROADMAP_SOURCE,
							},
							{ key: "assessor1Score", label: "Assessor 1 (0–10)" },
							{ key: "assessor2Score", label: "Assessor 2 (0–10)" },
							{ key: "industryScore", label: "Industry (0–10)" },
							{ key: "consensusScore", label: "Consensus" },
							{
								key: "attainmentPct",
								label: "CLO Att (%)",
								format: "percent",
								readOnly: true,
								source: PORTFOLIO_SOURCE,
							},
							{
								key: "level",
								label: "Level",
								options: ["Exceptional", "Proficient", "Basic", "Below Basic"],
								readOnly: true,
								source: CLO_SUMMARY_SOURCE,
							},
							{
								key: "evidenceNotes",
								label: "Evidence Notes",
								multiline: true,
							},
						],
						emptyText: "No rubric criteria scored",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "overall.cloAttainmentPct",
							label: "Overall CLO Attainment",
							format: "percent",
							readOnly: true,
							source: PORTFOLIO_SOURCE,
						},
						{
							key: "overall.level",
							label: "Overall Level",
							readOnly: true,
							source: CLO_SUMMARY_SOURCE,
						},
					],
				},
			],
		},
		{
			title: "4. Assessor Sign-Off",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "panelNotes",
							label: "Panel Notes",
							multiline: true,
						},
					],
				},
			],
			signatures: PORTFOLIO_SIGNATURES,
		},
	],
};

// shortcut: consensus rows are not stored separately; panelistRows remains the editable source payload.
/** Capstone / Culminating Panel Evaluation Sheet. */
export const capstonePanelEvaluationLayout: FormLayout = {
	title: "Capstone / Culminating Panel Evaluation Sheet",
	metadata: [
		{ label: "Phase", value: "CHECK" },
		{ label: "Evidence", value: "Direct" },
		{ label: "Deadline", value: "Per capstone cycle" },
		{ label: "Retention", value: "5 years" },
	],
	approval: "Panel signatures only; no Dean or VPAA.",
	purpose:
		"Record the Year 4 capstone panel, each panelist's PLO ratings, consensus rubric attainment and the panel's program-readiness declaration. Consensus target is at least 7.0 out of 10 (70%).",
	sections: [
		{
			title: "1. Capstone and Student Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.studentName",
							label: "Student Name",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "header.studentId",
							label: "Student ID",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "header.program",
							label: "Program",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{
							key: "header.academicYear",
							label: "Academic Year / AY",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{ key: "header.capstoneTitle", label: "Capstone Title" },
						{
							key: "header.panelDate",
							label: "Date of Panel",
							format: "date",
						},
						{ key: "header.venue", label: "Venue / Mode" },
						{ key: "header.type", label: "Type" },
						{
							key: "header.sectionCohort",
							label: "Section / Cohort (Year 4)",
							readOnly: true,
							source: COHORT_SOURCE,
						},
						{
							key: "header.panelMemberCount",
							label: "No. of Panel Members",
							readOnly: true,
							source: CAPSTONE_SOURCE,
						},
					],
				},
			],
		},
		{
			title: "2. Panel Composition",
			blocks: [
				{
					type: "fields",
					fields: [
						{ key: "header.chair", label: "Panel Chair (Faculty)" },
						{ key: "header.member2", label: "Panel Member (Faculty)" },
						{
							key: "header.industryAssessor",
							label: "Industry Assessor (required)",
							readOnly: true,
							source: REGISTRY_SOURCE,
						},
						{ key: "header.additionalPanelist", label: "Additional Member" },
					],
				},
			],
		},
		{
			title: "3. PLO-Based Rubric Scoring (target ≥7.0 consensus = 70%)",
			description:
				"Target: consensus ≥7.0 = 70%. PLO Attainment (%) = consensus ÷ 10 × 100. Ratings use the capstone rubric criteria from the Portfolio Roadmap and Rubric Standards.",
			blocks: [
				{
					type: "table",
					table: {
						title: "Rubric Scale",
						staticRows: RUBRIC_LEVEL_ROWS,
						columns: RUBRIC_LEVEL_COLUMNS,
					},
				},
				{
					type: "table",
					table: {
						title: "PLO Rubric Results",
						path: "ploScoringRows",
						columns: [
							{
								key: "ploCode",
								label: "PLO Code",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "criterionDimension",
								label: "Criterion / Dimension",
								readOnly: true,
								source: PORTFOLIO_ROADMAP_SOURCE,
							},
							{
								key: "chairScore",
								label: "Chair (0–10)",
								readOnly: true,
								source: CAPSTONE_SOURCE,
							},
							{
								key: "member2Score",
								label: "Member 2 (0–10)",
								readOnly: true,
								source: CAPSTONE_SOURCE,
							},
							{
								key: "industryScore",
								label: "Industry (0–10)",
								readOnly: true,
								source: CAPSTONE_SOURCE,
							},
							{
								key: "additionalMemberScore",
								label: "Add. Member (0–10)",
								readOnly: true,
								source: CAPSTONE_SOURCE,
							},
							{
								key: "consensusScore",
								label: "Consensus",
								readOnly: true,
								source: CAPSTONE_SOURCE,
							},
							{
								key: "attainmentPct",
								label: "PLO Att (%)",
								format: "percent",
								readOnly: true,
								source: CAPSTONE_SOURCE,
							},
							{
								key: "level",
								label: "Level",
								readOnly: true,
								source: CLO_SUMMARY_SOURCE,
							},
						],
						emptyText: "No consolidated PLO rubric results filed",
					},
				},
				{
					type: "table",
					table: {
						title: "Stored Panelist Ratings",
						path: "panelistRows",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add panelist",
						columns: [
							{ key: "panelistName", label: "Panelist" },
							{
								key: "panelistRole",
								label: "Role",
								options: ["faculty", "industry", "other"],
							},
							{
								key: "ploRatings",
								label: "PLO Ratings",
								source: CAPSTONE_SOURCE,
							},
							{
								key: "overallComments",
								label: "Comments",
								multiline: true,
							},
						],
						emptyText: "No panelist ratings filed",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "overallAveragePct",
							label: "Overall Average",
							format: "percent",
							readOnly: true,
							source: CAPSTONE_SOURCE,
						},
					],
				},
			],
		},
		{
			title: "4. Program-Readiness Declaration",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "programReadinessDeclaration",
							label: "Declaration",
							options: ["PROGRAM-READY", "NOT PROGRAM-READY"],
						},
						{
							key: "plosBelowProficient",
							label: "PLOs below Proficient",
							readOnly: true,
							source: CAPSTONE_SOURCE,
						},
						{
							key: "cqiActionRequired",
							label: "CQI Action Plan Entry Required",
							format: "yesNo",
							source: CQI_SOURCE,
						},
						{
							key: "panelNotes",
							label: "Panel Notes and Recommendations",
							multiline: true,
						},
					],
				},
			],
			signatures: CAPSTONE_SIGNATURES,
		},
	],
};

/** Cohort OJT Satisfactory Rate Summary. */
export const ojtSatisfactorySummaryLayout: FormLayout = {
	title: "Cohort OJT Satisfactory Rate Summary",
	metadata: [
		{ label: "Phase", value: "CHECK → ACT" },
		{ label: "Evidence", value: "Direct / Aggregate (from F10)" },
		{ label: "Deadline", value: "After all F10s are consolidated" },
		{ label: "Retention", value: "5 years" },
	],
	approval:
		"Academic Head / Authorized Official (approves/notes). The form does not name VPAA.",
	purpose:
		"Consolidate all supervisor evaluations for an OJT batch, count students satisfactory on every mapped competency, compute the cohort satisfactory rate, and document action when the benchmark is not met.",
	sections: [
		{
			title: "Section A: Program and Batch Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.program",
							label: "Program",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{
							key: "header.academicYear",
							label: "Academic Year",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{ key: "header.term", label: "Term" },
						{
							key: "header.ojtCourse",
							label: "OJT Course",
							readOnly: true,
							source: CURRICULUM_SOURCE,
						},
						{ key: "header.batch", label: "Batch" },
						{ key: "header.section", label: "Section" },
						{ key: "header.ojtCoordinator", label: "OJT Coordinator" },
						{
							key: "header.dateConsolidated",
							label: "Date Consolidated",
							format: "date",
						},
						{
							key: "header.hostCompanyCount",
							label: "No. of Host Companies",
							readOnly: true,
							source: OJT_SUMMARY_SOURCE,
						},
						{
							key: "header.evaluationsReceivedCount",
							label: "No. of Supervisor Evaluations Received",
							readOnly: true,
							source: OJT_SOURCE,
						},
					],
				},
			],
		},
		{
			title: "Section B: Student Consolidation Roster",
			blocks: [
				{
					type: "table",
					table: {
						path: "studentRoster",
						columns: [
							{ key: "number", label: "No.", readOnly: true },
							{
								key: "studentName",
								label: "Student Name",
								readOnly: true,
								source: OJT_SOURCE,
							},
							{
								key: "studentId",
								label: "Student ID",
								readOnly: true,
								source: OJT_SOURCE,
							},
							{
								key: "companyAgency",
								label: "Company / Agency",
								readOnly: true,
								source: OJT_SOURCE,
							},
							{
								key: "lowestRating",
								label: "Lowest Rating (1–5)",
								readOnly: true,
								source: OJT_SOURCE,
							},
							{
								key: "lowRatingCount",
								label: "No. Rated 1 or 2",
								readOnly: true,
								source: OJT_SOURCE,
							},
							{
								key: "satisfactoryOnAll",
								label: "Satisfactory on All?",
								format: "yesNo",
								readOnly: true,
								source: OJT_SOURCE,
							},
						],
						emptyText: "No consolidated OJT roster filed",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "rosterTotal.satisfactoryCount",
							label: "TOTAL — Satisfactory on All",
							readOnly: true,
							source: OJT_SUMMARY_SOURCE,
						},
					],
				},
			],
		},
		{
			title: "Section C: Cohort OJT Satisfactory Rate (Formula 11B)",
			description:
				"OJT Cohort Satisfactory Rate (%) = satisfactory on all mapped competencies ÷ total OJT students in batch × 100.",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "cohortRate.totalStudents",
							label: "Total OJT Students in Batch",
							readOnly: true,
							source: OJT_SUMMARY_SOURCE,
						},
						{
							key: "cohortRate.satisfactoryStudents",
							label: "No. Satisfactory on All Mapped Competencies",
							readOnly: true,
							source: OJT_SUMMARY_SOURCE,
						},
						{
							key: "cohortRate.satisfactoryRatePct",
							label: "OJT Cohort Satisfactory Rate",
							format: "percent",
							readOnly: true,
							source: OJT_SUMMARY_SOURCE,
						},
						{
							key: "cohortRate.benchmarkPct",
							label: "Benchmark",
							format: "percent",
							readOnly: true,
							source: OJT_SUMMARY_SOURCE,
						},
						{
							key: "cohortRate.status",
							label: "Status",
							options: ["MET", "NOT MET"],
							readOnly: true,
							source: OJT_SUMMARY_SOURCE,
						},
					],
				},
				{
					type: "table",
					table: {
						title: "Benchmark Guide",
						staticRows: [
							{
								indicator: "Benchmark",
								data: "≥70%",
								status:
									"MET when the cohort rate is at least 70%; otherwise NOT MET",
							},
						],
						columns: [
							{ key: "indicator", label: "Indicator", readOnly: true },
							{ key: "data", label: "Data", readOnly: true },
							{ key: "status", label: "Status Guide", readOnly: true },
						],
					},
				},
				{
					type: "note",
					text: `The cohort satisfactory rate is carried to ${PLO_SUMMARY_SOURCE} and ${PEO_REPORT_SOURCE}.`,
				},
			],
		},
		{
			title: "Section D: Analysis and Action Plan (required if NOT MET)",
			description: "Required when the cohort status is NOT MET.",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "analysis.summaryOfResults",
							label: "Summary of Results",
							multiline: true,
						},
					],
				},
				{
					type: "table",
					table: {
						path: "actionPlan",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add action",
						columns: [
							{ key: "findingGap", label: "Finding / Gap", multiline: true },
							{
								key: "actionToBeTaken",
								label: "Action to Be Taken",
								multiline: true,
							},
							{ key: "responsible", label: "Responsible" },
							{ key: "targetDate", label: "Target Date", format: "date" },
						],
						emptyText: "No action plan recorded",
					},
				},
			],
		},
		{
			title: "Section E: Approval and Distribution",
			signatures: [
				{
					role: "Prepared/Consolidated by (OJT Coordinator)",
					nameKey: "header.ojtCoordinator",
					designationKey: "signatures.ojtCoordinator.designation",
					dateKey: "signatures.ojtCoordinator.date",
				},
				{
					role: "Reviewed by (Program Head/Dean)",
					nameKey: "signatures.programHeadDean.name",
					designationKey: "signatures.programHeadDean.designation",
					dateKey: "signatures.programHeadDean.date",
				},
				{
					role: "Approved/Noted by (Academic Head / Authorized Official)",
					nameKey: "signatures.academicHead.name",
					designationKey: "signatures.academicHead.designation",
					dateKey: "signatures.academicHead.date",
				},
			],
		},
	],
};

// shortcut: assessment, cohort-summary and at-risk paths are manual-only until the backend exposes them.
/** Mid-Cycle CLO Attainment Summary (by Year-Level Cohort). */
export const midCycleAttainmentLayout: FormLayout = {
	title: "Mid-Cycle CLO Attainment Summary (by Year-Level Cohort)",
	metadata: [
		{ label: "Phase", value: "DO / CHECK" },
		{ label: "Evidence", value: "Direct (Formative)" },
		{ label: "Deadline", value: "Computed end of Week 12" },
		{ label: "Retention", value: "5 years" },
	],
	approval: "Program Chair only. No signature block is shown in the manual.",
	purpose:
		"Summarize formative assessment evidence and mid-cycle CLO attainment for each year-level cohort, identify early warning and at-risk students, and record immediate intervention before the full-term Course Assessment Report.",
	sections: [
		{
			title: "Part 1: Course and Submission Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.courseTitle",
							label: "Course Title",
							readOnly: true,
							source: COURSE_SOURCE,
						},
						{
							key: "header.courseCode",
							label: "Course Code",
							readOnly: true,
							source: COURSE_SOURCE,
						},
						{
							key: "header.academicYear",
							label: "Academic Year",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{
							key: "header.program",
							label: "Program",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{ key: "header.semester", label: "Semester" },
						{
							key: "header.section",
							label: "Section(s)",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "header.studentCountEnrolled",
							label: "No. Enrolled",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "header.yearLevelCohort",
							label: "Year Level",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "header.facultyName",
							label: "Faculty",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "header.assessmentWeek",
							label: "Assessment Week",
							readOnly: true,
							source: CALENDAR_SOURCE,
						},
						{
							key: "header.periodCovered",
							label: "Period Covered (Weeks 1–12)",
							readOnly: true,
							source: CALENDAR_SOURCE,
						},
						{
							key: "header.dateAdministered",
							label: "Date Administered",
							format: "date",
						},
						{
							key: "header.dateSubmittedToPc",
							label: "Date Submitted to Program Chair",
							format: "date",
						},
					],
				},
				{ type: "note", text: "1.1 Assessments Used" },
				{
					type: "table",
					table: {
						path: "assessments",
						columns: [
							{ key: "number", label: "#", readOnly: true },
							{
								key: "titleDescription",
								label: "Assessment Title / Description",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "type",
								label: "Type",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "week",
								label: "Week",
								readOnly: true,
								source: CALENDAR_SOURCE,
							},
							{
								key: "maxScore",
								label: "Max Score",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "clos",
								label: "CLO(s)",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "bloomsAndIpd",
								label: "Bloom's & I-P-D",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
						],
						emptyText: "No formative assessments filed",
					},
				},
			],
		},
		{
			title: "Part 2: Attainment by Cohort (repeat for Years 1–4)",
			headingLevel: 3,
			description:
				"Repeat for Years 1–4. If a cohort is not present, mark it absent and skip its rows. Mid-cycle attainment is the average of the assessment CLO percentages.",
			blocks: [
				{ type: "note", text: "Attainment by Cohort (Years 1–4)" },
				{
					type: "table",
					table: {
						path: "cohortRows",
						editable: true,
						groupBy: "yearLevel",
						groupLabels: {
							"1": "Year 1",
							"2": "Year 2",
							"3": "Year 3",
							"4": "Year 4",
						},
						columns: [
							{ key: "yearLevel", label: "Year Level" },
							{
								key: "cloCode",
								label: "CLO Code",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "cloDescription",
								label: "CLO Statement",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: CURRICULUM_SOURCE,
							},
							{
								key: "formativeAvgPct",
								label: "Formative Avg (%)",
								format: "percent",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "quizShortTestAvgPct",
								label: "Quiz / Short Test Avg (%)",
								format: "percent",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "rubricAvgPct",
								label: "Rubric Avg (%)",
								format: "percent",
								readOnly: true,
								source: `${RAW_CLO_SOURCE}; ${PORTFOLIO_SOURCE}`,
							},
							{
								key: "attainmentPct",
								label: "Mid-Cycle CLO Att (%)",
								format: "percent",
								readOnly: true,
								source: MID_CYCLE_SOURCE,
							},
							{
								key: "benchmarkPct",
								label: "Benchmark",
								format: "percent",
								readOnly: true,
								source: MID_CYCLE_SOURCE,
							},
							{
								key: "status",
								label: "Status vs ≥70%",
								options: ["MET", "NOT MET", "EARLY WARNING"],
								readOnly: true,
								source: MID_CYCLE_SOURCE,
							},
							{
								key: "studentCount",
								label: "Students in Section",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "belowTargetCount",
								label: "No. At-Risk",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
						],
						emptyText: "No mid-cycle CLO attainment recorded",
					},
				},
				{
					type: "table",
					table: {
						title: "Cohort Summary and Cohort Average",
						path: "cohortSummaries",
						editable: true,
						staticRows: [
							{ yearLevel: "1" },
							{ yearLevel: "2" },
							{ yearLevel: "3" },
							{ yearLevel: "4" },
						],
						columns: [
							{ key: "yearLevel", label: "Year Level", readOnly: true },
							{
								key: "studentCount",
								label: "No. of Students in Section",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "atRiskCount",
								label: "No. At-Risk",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "cohortPresent",
								label: "Cohort Present?",
								format: "yesNo",
							},
							{
								key: "cohortAveragePct",
								label: "Cohort Average",
								format: "percent",
								readOnly: true,
								source: MID_CYCLE_SOURCE,
							},
						],
						emptyText: "No cohort summary filed",
					},
				},
				{ type: "note", text: "At-Risk Students (per cohort)" },
				{
					type: "table",
					table: {
						path: "atRiskStudents",
						editable: true,
						columns: [
							{
								key: "studentName",
								label: "Student Name",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "studentId",
								label: "Student ID",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "atRiskClos",
								label: "CLO(s) At-Risk",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "midCycleAttainmentPct",
								label: "Mid-Cycle Att (%)",
								format: "percent",
								readOnly: true,
								source: MID_CYCLE_SOURCE,
							},
							{
								key: "assessmentType",
								label: "Assessment Type",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "assessmentWeek",
								label: "Assessment Week",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "yearLevelCohort",
								label: "Year / Cohort",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "immediateIntervention",
								label: "Immediate Intervention (action + faculty + date)",
								multiline: true,
							},
						],
						filedColumns: [
							{
								key: "student",
								label: "Student Name / ID",
								joinKeys: ["studentName", "studentId"],
							},
							{ key: "atRiskClos", label: "CLO(s) At-Risk" },
							{
								key: "midCycleAttainmentPct",
								label: "Mid-Cycle Att (%)",
								format: "percent",
							},
							{
								key: "assessment",
								label: "Assessment Type / Week",
								joinKeys: ["assessmentType", "assessmentWeek"],
							},
							{ key: "yearLevelCohort", label: "Year / Cohort" },
							{
								key: "immediateIntervention",
								label: "Immediate Intervention (action + faculty + date)",
							},
						],
						emptyText: "No at-risk students recorded",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "atRisk.count",
							label: "Total At-Risk Students",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "atRisk.dateReportedToPc",
							label: "Date Reported to Program Chair",
							format: "date",
							readOnly: true,
						},
					],
				},
			],
		},
	],
};
