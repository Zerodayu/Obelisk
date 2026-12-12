import {
	ASSESSMENT_TYPES,
	BLOOMS_LEVELS,
	ROOT_CAUSES,
} from "../../../constants/obe";
import type { Column, FormLayout } from "../types";

const PROGRAM_MATRIX = "↪ F01";
const CURRICULUM_MAP = "↪ F03";
const RAW_DATA = "↪ F08";
const EXIT_SURVEY = "↪ F20";
const EXIT_INTERVIEW = "↪ F21";
const EXIT_TABULATION = "↪ F22";
const CAR = "↪ F23";
const STUDENT_PROFILE = "↪ F24";
const PLO_SUMMARY = "↪ F25";
const COHORT_TRACKING = "↪ F26";
const GAP_ANALYSIS = "↪ F27";
const CQI_PLAN = "↪ F28";
const ALUMNI_SURVEY = "↪ F31";
const ALUMNI_TRACER = "↪ F32";
const OJT_EVALUATION = "↪ F10";
const PAC_VALIDATION = "↪ F37";
const CTL_REPORT = "↪ F30";

// NOTE: Generated payload keys stay exact; manual-only sections use explicit paths for generic drafts.
const EXIT_RATING_COLUMNS: Column[] = [
	{ key: "rating5Count", label: "5", readOnly: true, source: EXIT_SURVEY },
	{ key: "rating4Count", label: "4", readOnly: true, source: EXIT_SURVEY },
	{ key: "rating3Count", label: "3", readOnly: true, source: EXIT_SURVEY },
	{ key: "rating2Count", label: "2", readOnly: true, source: EXIT_SURVEY },
	{ key: "rating1Count", label: "1", readOnly: true, source: EXIT_SURVEY },
	{
		key: "respondentCount",
		label: "N",
		readOnly: true,
		source: EXIT_TABULATION,
	},
	{
		key: "percent45",
		label: "% (4+5)",
		format: "percent",
		readOnly: true,
		source: EXIT_TABULATION,
	},
	{ key: "mean", label: "Mean", readOnly: true, source: EXIT_TABULATION },
];

const OPEN_ENDED_COLUMNS: Column[] = [
	{
		key: "recurringTheme",
		label: "Recurring Theme",
		source: EXIT_SURVEY,
	},
	{
		key: "studentCount",
		label: "No. of Students",
		readOnly: true,
		source: EXIT_TABULATION,
	},
	{
		key: "representativeResponse",
		label: "Representative Response",
		multiline: true,
		source: EXIT_SURVEY,
	},
];

const CAR_ASSESSMENT_COLUMNS: Column[] = [
	{ key: "cloCode", label: "CLO", readOnly: true, source: CAR },
	{
		key: "cloDescription",
		label: "CLO Statement",
		readOnly: true,
		source: CAR,
	},
	{
		key: "attainmentPct",
		label: "Attainment",
		format: "percent",
		readOnly: true,
		source: CAR,
	},
	{
		key: "belowBenchmark",
		label: "Below Benchmark",
		format: "yesNo",
		readOnly: true,
		source: CAR,
	},
];

const GAP_PLO_COLUMNS: Column[] = [
	{ key: "ploCode", label: "PLO", readOnly: true, source: PROGRAM_MATRIX },
	{
		key: "ploDescription",
		label: "PLO Statement",
		readOnly: true,
		source: PROGRAM_MATRIX,
	},
	{
		key: "cohorts",
		label: "Cohort Attainment",
		readOnly: true,
		source: COHORT_TRACKING,
	},
	{
		key: "programAvgPct",
		label: "Program Average",
		format: "percent",
		readOnly: true,
		source: GAP_ANALYSIS,
	},
	{ key: "status", label: "Status", readOnly: true, source: GAP_ANALYSIS },
	{
		key: "notMetCohorts",
		label: "Cohorts Not Met",
		readOnly: true,
		source: GAP_ANALYSIS,
	},
];

const ROOT_CAUSE_GUIDE_ROWS: Record<string, unknown>[] = [
	{
		category: "1 Curriculum",
		typicalCauses: "Misalignment, sequencing, prerequisites",
		carEvidence: `Part 1.1 vs ${CURRICULUM_MAP}`,
	},
	{
		category: "2 Instruction",
		typicalCauses: "Strategy, pacing, time on task",
		carEvidence: "Part 6 teaching strategies",
	},
	{
		category: "3 Assessment",
		typicalCauses: "Invalid rubric, few items, unclear criteria",
		carEvidence: "Part 2 and Part 1.1",
	},
	{
		category: "4 Student",
		typicalCauses: "Preparedness, attendance, workload",
		carEvidence: "Parts 4 and 1",
	},
	{
		category: "5 Resources",
		typicalCauses: "Labs, equipment, class size, load",
		carEvidence: "Part 6 teaching strategies and Part 2.3",
	},
	{
		category: "6 Industry Alignment",
		typicalCauses: "Outdated content or skills",
		carEvidence: `${OJT_EVALUATION}; Part 6.1; ${PAC_VALIDATION}`,
	},
];

/** PLO Attainment (Indirect): Exit Interview Tabulation and Summary. */
export const exitInterviewTabulationLayout: FormLayout = {
	title: "PLO Attainment (Indirect): Exit Interview Tabulation and Summary",
	metadata: [
		{ label: "Phase", value: "CHECK / ACT" },
		{ label: "Evidence", value: "Indirect" },
		{ label: "Deadline", value: "Within graduation term" },
		{ label: "Retention", value: "5 years" },
	],
	approval: 'Dean ("Noted by"); AQAU receives.',
	purpose:
		"Tabulate graduating students’ interview ratings and open-ended responses, compare PLO self-assessment and experience results, and record follow-up actions.",
	sections: [
		{
			title: "Section A: Program and Response Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{ key: "header.program", label: "Program", source: PROGRAM_MATRIX },
						{
							key: "header.academicYear",
							label: "Academic Year",
							source: PROGRAM_MATRIX,
						},
						{
							key: "header.graduatingTerm",
							label: "Graduating Term",
							source: EXIT_TABULATION,
						},
						{
							key: "header.interviewPeriod",
							label: "Interview Period",
							source: EXIT_TABULATION,
						},
						{
							key: "header.preparedBy",
							label: "Prepared by",
							source: EXIT_TABULATION,
						},
						{ key: "header.noGraduating", label: "No. Graduating" },
						{
							key: "header.noInterviewed",
							label: "No. Interviewed (N)",
							readOnly: true,
							source: EXIT_SURVEY,
						},
						{
							key: "header.participationRatePct",
							label: "Participation Rate",
							format: "percent",
							readOnly: true,
							source: EXIT_TABULATION,
						},
					],
				},
			],
		},
		{
			title: "Section B: Computation Guide",
			blocks: [
				{
					type: "note",
					text: "% (4+5) = (n₄+n₅) ÷ N × 100 · Mean = Σ(rating × count) ÷ N",
				},
				{
					type: "table",
					table: {
						title: "Mean Interpretation",
						staticRows: [
							{
								mean: "4.21–5.00",
								ploSelfAssessment: "Highly Attained",
								experience: "Strongly Agree",
							},
							{
								mean: "3.41–4.20",
								ploSelfAssessment: "Attained",
								experience: "Agree",
							},
							{
								mean: "2.61–3.40",
								ploSelfAssessment: "Moderately Attained",
								experience: "Neutral",
							},
							{
								mean: "1.81–2.60",
								ploSelfAssessment: "Slightly Attained",
								experience: "Disagree",
							},
							{
								mean: "1.00–1.80",
								ploSelfAssessment: "Not Attained",
								experience: "Strongly Disagree",
							},
						],
						columns: [
							{ key: "mean", label: "Mean" },
							{ key: "ploSelfAssessment", label: "PLO Self-Assessment" },
							{ key: "experience", label: "Experience" },
						],
					},
				},
			],
		},
		{
			title: "Section C: Plans After Graduation",
			blocks: [
				{
					type: "table",
					table: {
						title: "Graduation Plans",
						path: "plans",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add plan",
						columns: [
							{ key: "plan", label: "Plan", source: EXIT_SURVEY },
							{
								key: "studentCount",
								label: "No. of Students",
								readOnly: true,
								source: EXIT_TABULATION,
							},
							{
								key: "percent",
								label: "%",
								format: "percent",
								readOnly: true,
								source: EXIT_TABULATION,
							},
						],
						emptyText:
							"No plans tabulated; include related employment, unrelated employment, licensure review, further studies, undecided, other and total.",
					},
				},
				{
					type: "table",
					table: {
						title: "OJT Sites (optional)",
						path: "ojtSites",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add OJT site",
						columns: [
							{
								key: "companySite",
								label: "Company / Site",
								source: EXIT_SURVEY,
							},
							{
								key: "studentCount",
								label: "No. of Students",
								readOnly: true,
								source: EXIT_TABULATION,
							},
							{
								key: "percent",
								label: "%",
								format: "percent",
								readOnly: true,
								source: EXIT_TABULATION,
							},
						],
						emptyText: "No OJT sites recorded",
					},
				},
			],
		},
		{
			title: "Section D: PLO Self-Assessment Results",
			blocks: [
				{
					type: "table",
					table: {
						path: "ploResults",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_MATRIX,
							},
							...EXIT_RATING_COLUMNS,
							{
								key: "targetMet",
								label: "Target Met? (≥80%)",
								format: "yesNo",
								readOnly: true,
								source: EXIT_TABULATION,
							},
						],
						emptyText: "No PLO self-assessment results",
					},
				},
				{
					type: "table",
					table: {
						title: "PLO Reference",
						path: "ploReference",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_MATRIX,
							},
							{
								key: "approvedStatement",
								label: "Approved Statement",
								readOnly: true,
								source: PROGRAM_MATRIX,
							},
						],
						emptyText: "No approved PLO statements",
					},
				},
			],
		},
		{
			title: "Section E: Experience Results",
			blocks: [
				{
					type: "table",
					table: {
						path: "experienceResults",
						columns: [
							{ key: "itemNo", label: "No.", readOnly: true },
							{
								key: "statement",
								label: "Statement",
								readOnly: true,
								source: EXIT_SURVEY,
							},
							...EXIT_RATING_COLUMNS,
						],
						filedColumns: [
							{ key: "itemNo", label: "No." },
							{
								key: "statement",
								label: 'Statement (F21 items 1–5 and "Overall prepared")',
							},
							{ key: "rating5Count", label: "5" },
							{ key: "rating4Count", label: "4" },
							{ key: "rating3Count", label: "3" },
							{ key: "rating2Count", label: "2" },
							{ key: "rating1Count", label: "1" },
							{ key: "respondentCount", label: "N" },
							{ key: "percent45", label: "% (4+5)", format: "percent" },
							{ key: "mean", label: "Mean" },
						],
						emptyText:
							"No experience results; include interview items 1–5 and overall preparedness.",
					},
				},
			],
		},
		{
			title: "Section F: Open-Ended Summary",
			blocks: [
				{
					type: "table",
					table: {
						title: "Strengths",
						path: "openEnded.strengths",
						columns: OPEN_ENDED_COLUMNS,
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add strength theme",
						emptyText: "No strength themes",
					},
				},
				{
					type: "table",
					table: {
						title: "Areas for Improvement",
						path: "openEnded.improvements",
						columns: OPEN_ENDED_COLUMNS,
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add improvement theme",
						emptyText: "No improvement themes",
					},
				},
				{
					type: "table",
					table: {
						title: "OJT Experience",
						path: "openEnded.ojtExperience",
						columns: OPEN_ENDED_COLUMNS,
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add OJT theme",
						emptyText: "No OJT themes",
					},
				},
				{
					type: "table",
					table: {
						title: "Suggestions",
						path: "openEnded.suggestions",
						columns: OPEN_ENDED_COLUMNS,
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add suggestion theme",
						emptyText: "No suggestion themes",
					},
				},
				{
					type: "table",
					table: {
						title: "Post-Graduation Plans",
						path: "openEnded.plans",
						columns: OPEN_ENDED_COLUMNS,
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add plan theme",
						emptyText: "No plan themes",
					},
				},
			],
		},
		{
			title: "Section G: Concerns and Follow-Up",
			blocks: [
				{
					type: "table",
					table: {
						path: "concerns",
						columns: [
							{ key: "concern", label: "Concern", source: EXIT_INTERVIEW },
							{
								key: "studentCount",
								label: "No. of Students",
								readOnly: true,
								source: EXIT_TABULATION,
							},
							{
								key: "referredTo",
								label: "Office / Person",
								source: EXIT_INTERVIEW,
							},
							{
								key: "actionTaken",
								label: "Action Taken",
								multiline: true,
								source: EXIT_INTERVIEW,
							},
							{
								key: "status",
								label: "Status",
								options: ["Open", "Closed"],
								source: EXIT_TABULATION,
							},
						],
						filedColumns: [
							{ key: "concern", label: "Concern" },
							{ key: "studentCount", label: "No. of Students" },
							{ key: "referredTo", label: "Office / Person" },
							{ key: "actionTaken", label: "Action Taken" },
							{ key: "status", label: "Status (☐Open ☐Closed)" },
						],
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add concern",
						emptyText: "No concerns requiring follow-up",
					},
				},
			],
		},
		{
			title: "Section H: Analysis and Action Plan",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "analysis.plosMet",
							label: "PLOs Met",
							multiline: true,
							source: EXIT_TABULATION,
						},
						{
							key: "analysis.plosBelow",
							label: "PLOs Below Target",
							multiline: true,
							source: EXIT_TABULATION,
						},
						{
							key: "analysis.comparisonWithOtherEvidence",
							label: "Comparison with Other Evidence",
							multiline: true,
						},
						{
							key: "analysis.keyFindings",
							label: "Key Findings",
							multiline: true,
						},
					],
				},
				{
					type: "table",
					table: {
						path: "actionPlan",
						columns: [
							{
								key: "ploOrArea",
								label: "PLO / Area",
								readOnly: true,
								source: EXIT_TABULATION,
							},
							{ key: "finding", label: "Finding", multiline: true },
							{
								key: "action",
								label: "Action",
								multiline: true,
								source: CQI_PLAN,
							},
							{
								key: "personResponsible",
								label: "Person Responsible",
								source: CQI_PLAN,
							},
							{ key: "timeline", label: "Timeline", source: CQI_PLAN },
						],
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add action",
						emptyText: "No follow-up actions",
					},
				},
			],
		},
		{
			title: "Section I: Certification",
			signatures: [
				{
					role: "Prepared by (Program Office)",
					nameKey: "signatures.programOffice.name",
				},
				{
					role: "Reviewed by (Program Chair)",
					nameKey: "signatures.programChair.name",
				},
				{ role: "Noted by (Dean)", nameKey: "signatures.dean.name" },
				{ role: "Received by AQAU", nameKey: "signatures.aqau.name" },
			],
		},
	],
};

/** Course Assessment Report (CAR): CLO Attainment per Assessment Type. */
export const courseAssessmentReportLayout: FormLayout = {
	title: "Course Assessment Report (CAR): CLO Attainment per Assessment Type",
	metadata: [
		{ label: "Phase", value: "CHECK" },
		{ label: "Evidence", value: "Direct" },
		{ label: "Retention", value: "5 years" },
	],
	approval:
		"Full canonical ladder: Program Chair → Dean → AQAU → VPAA; AQAU receives. Dean written approval is still needed for a deadline extension.",
	purpose:
		"Consolidate CLO attainment by assessment type and cohort, identify at-risk students and below-benchmark CLOs, and document course-level CQI and indirect evidence.",
	sections: [
		{
			title: "Part 1: Course and Faculty Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{ key: "part1.courseCode", label: "Course Code", source: RAW_DATA },
						{
							key: "part1.courseTitle",
							label: "Course Title",
							source: RAW_DATA,
						},
						{
							key: "part1.schoolYear",
							label: "Academic Year",
							source: PROGRAM_MATRIX,
						},
						{
							key: "part1.programName",
							label: "Program",
							source: PROGRAM_MATRIX,
						},
						{ key: "part1.semester", label: "Semester", source: RAW_DATA },
						{
							key: "part1.term",
							label: "Term",
							options: ["Prelim", "Midterm", "Finals"],
							required: true,
							source: CAR,
						},
						{ key: "part1.sectionCode", label: "Section(s)", source: RAW_DATA },
						{
							key: "part1.yearLevel",
							label: "Year",
							format: "integer",
							required: true,
							source: RAW_DATA,
						},
						{
							key: "part1.facultyName",
							label: "Faculty",
							required: true,
							source: RAW_DATA,
						},
						{
							key: "part1.noEnrolled",
							label: "No. Enrolled",
							readOnly: true,
							source: RAW_DATA,
						},
						{
							key: "part1.noCompleted",
							label: "No. Completed",
							readOnly: true,
							source: RAW_DATA,
						},
						{
							key: "part1.dateSubmitted",
							label: "Date Submitted",
							format: "date",
							required: true,
							source: CAR,
						},
						{
							key: "part1.designation",
							label: "Designation",
							required: true,
							source: CAR,
						},
					],
				},
				{
					type: "checklist",
					items: [
						{
							key: "dataCompletenessMet",
							label: "≥60% data completeness met",
							source: CAR,
						},
					],
				},
				{
					type: "table",
					table: {
						title: "1.1 CLOs and PLO Mapping",
						path: "part1.cloPloMapping",
						editable: true,
						// NOTE: only autofilled/mapped CLO rows show — all-blank mapping rows hide.
						blankRows: 0,
						hideWhenAllBlank: [
							"ploCode",
							"bloomsLevel",
							"ipdStage",
							"assessmentTypes",
							"weightInGradePct",
						],
						columns: [
							{
								key: "cloCode",
								label: "CLO Code",
								readOnly: true,
								source: CAR,
							},
							{
								key: "cloDescription",
								label: "CLO Statement",
								readOnly: true,
								source: CAR,
							},
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: CURRICULUM_MAP,
							},
							{
								key: "bloomsLevel",
								label: "Bloom’s",
								options: [...BLOOMS_LEVELS],
								source: CAR,
							},
							{
								key: "ipdStage",
								label: "I-P-D",
								readOnly: true,
								source: CURRICULUM_MAP,
							},
							{
								key: "assessmentTypes",
								label: "Assessment Type(s)",
								options: [...ASSESSMENT_TYPES],
								source: RAW_DATA,
							},
							{
								key: "weightInGradePct",
								label: "Weight in Grade (%)",
								format: "percent",
								source: RAW_DATA,
							},
						],
						filedColumns: [
							{ key: "cloCode", label: "CLO Code" },
							{
								key: "cloDescription",
								label: "CLO Statement (from OBE Syllabus)",
							},
							{ key: "ploCode", label: "PLO" },
							{ key: "bloomsLevel", label: "Bloom's" },
							{ key: "ipdStage", label: "I-P-D" },
							{ key: "assessmentTypes", label: "Assessment Type(s)" },
							{
								key: "weightInGradePct",
								label: "Weight in Grade (%)",
								format: "percent",
							},
						],
						emptyText: "No CLOs mapped",
					},
				},
			],
		},
		{
			title:
				"Part 2: Attainment by Assessment Type (each ends with SECTION AVERAGE)",
			description: "Each assessment type ends with a section average.",
			blocks: [
				{
					type: "note",
					text: "Exams and quizzes record the number of quizzes and whether midterm and final examinations were administered.",
				},
				{
					type: "table",
					table: {
						title: "Composite Attainment (stored calculation)",
						path: "part2.composite",
						hiddenInFiled: true,
						columns: CAR_ASSESSMENT_COLUMNS,
						emptyText: "No composite attainment data",
					},
				},
				{
					type: "table",
					table: {
						title: "2.1 Exams and Quizzes",
						path: "part2.exams",
						columns: CAR_ASSESSMENT_COLUMNS,
						filedColumns: [
							{ key: "cloCode", label: "CLO" },
							{ key: "cloDescription", label: "Description" },
							{ key: "maxScore", label: "Max Score" },
							{
								key: "attainmentPct",
								label: "Quiz Avg (%)",
								format: "percent",
							},
							{ key: "midtermPct", label: "Midterm (%)", format: "percent" },
							{ key: "finalPct", label: "Final (%)", format: "percent" },
						],
						emptyText: "No examination data",
					},
				},
				{
					type: "note",
					text: "Rubric-scored outputs record output titles, criteria counts and output percentages.",
				},
				{
					type: "table",
					table: {
						title: "2.2 Rubric-Scored Outputs",
						path: "part2.rubric",
						columns: CAR_ASSESSMENT_COLUMNS,
						filedColumns: [
							{ key: "cloCode", label: "CLO" },
							{ key: "cloDescription", label: "Description" },
							{ key: "criteriaCount", label: "No. of Criteria" },
							{ key: "output1Pct", label: "Output 1 (%)", format: "percent" },
							{ key: "output2Pct", label: "Output 2 (%)", format: "percent" },
							{ key: "output3Pct", label: "Output 3 (%)", format: "percent" },
							{ key: "attainmentPct", label: "Average (%)", format: "percent" },
						],
						emptyText: "No rubric data",
					},
				},
				{
					type: "table",
					table: {
						title: "2.3 Performance Tasks",
						path: "part2.perfTasks",
						columns: CAR_ASSESSMENT_COLUMNS,
						filedColumns: [
							{ key: "cloCode", label: "CLO" },
							{ key: "cloDescription", label: "Description" },
							{ key: "task1Pct", label: "Task 1 (%)", format: "percent" },
							{ key: "task2Pct", label: "Task 2 (%)", format: "percent" },
							{ key: "task3Pct", label: "Task 3 (%)", format: "percent" },
							{ key: "attainmentPct", label: "Average (%)", format: "percent" },
						],
						emptyText: "No performance-task data",
					},
				},
				{
					type: "note",
					text: "Portfolio / capstone records the event, date and milestone: Y1 seeding, Y2 development, Y3 review or Y4 exhibition.",
				},
				{
					type: "table",
					table: {
						title: "2.4 Portfolio / Capstone",
						path: "part2.portfolio",
						columns: CAR_ASSESSMENT_COLUMNS,
						filedColumns: [
							{ key: "cloCode", label: "CLO" },
							{ key: "cloDescription", label: "Rubric Criterion (F04)" },
							{ key: "ploCode", label: "PLO" },
							{ key: "avgScore", label: "Avg Score (0–10)" },
							{ key: "attainmentPct", label: "CLO Att (%)", format: "percent" },
							{ key: "belowBenchmark", label: "No. Below Benchmark" },
							{ key: "level", label: "Level" },
						],
						emptyText: "No portfolio data",
					},
				},
			],
		},
		{
			title:
				"Part 3: Consolidated CLO Summary by Cohort (Years 1–4, each with COHORT AVG)",
			description:
				"Years 1–4, each with cohort average; status is MET or NOT MET against the 70% benchmark.",
			blocks: [
				// shortcut: nested cohort rows render as JSON until the layout renderer supports nested tables.
				{
					type: "table",
					table: {
						path: "part3",
						columns: [
							{
								key: "yearLevel",
								label: "Cohort",
								readOnly: true,
								source: CAR,
							},
							{
								key: "rows",
								label: "CLO Attainment",
								readOnly: true,
								source: CAR,
							},
							{
								key: "cohortAvg",
								label: "Cohort Average",
								readOnly: true,
								source: CAR,
							},
						],
						filedColumns: [
							{
								key: "cloAndCohort",
								label: "CLO & Cohort",
								joinKeys: ["cloCode", "yearLevel"],
								joinWith: " · ",
							},
							{ key: "examPct", label: "Exam/Quiz (%)", format: "percent" },
							{ key: "atPct", label: "Rubric (%)", format: "percent" },
							{ key: "tlaPct", label: "Perf. Task (%)", format: "percent" },
							{ key: "outputPct", label: "Portfolio (%)", format: "percent" },
							{
								key: "weightedAvgPct",
								label: "Weighted Avg (%)",
								format: "percent",
							},
							{ key: "level", label: "Level" },
							{ key: "status", label: "Status" },
						],
						rowPath: "rows",
						groupBy: "yearLevel",
						emptyText: "No cohort summary",
					},
				},
				{
					type: "note",
					text: "Each CLO row carries exam/quiz, rubric, performance-task and portfolio percentages, weighted average, level and status.",
				},
			],
		},
		{
			title: "Part 4: At-Risk Students",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "part4.count",
							label: "No. At-Risk",
							readOnly: true,
							source: CAR,
						},
						{
							key: "part4.dateReportedToProgramChair",
							label: "Date Reported to Program Chair",
							format: "date",
							source: CAR,
						},
					],
				},
				{
					type: "table",
					table: {
						path: "part4.rows",
						editable: true,
						columns: [
							{
								key: "studentName",
								label: "Student Name",
								readOnly: true,
								source: RAW_DATA,
							},
							{
								key: "studentNumber",
								label: "Student ID",
								readOnly: true,
								source: RAW_DATA,
							},
							{
								key: "yearLevel",
								label: "Cohort",
								readOnly: true,
								source: RAW_DATA,
							},
							{
								key: "atRiskClos",
								label: "CLO(s) At-Risk",
								readOnly: true,
								source: CAR,
							},
							{
								key: "intervention",
								label: "Intervention (action + date)",
								multiline: true,
								required: true,
								source: CAR,
							},
						],
						filedColumns: [
							{
								key: "student",
								label: "Student Name / ID",
								joinKeys: ["studentName", "studentNumber"],
							},
							{ key: "atRiskClos", label: "CLO(s) At-Risk" },
							{ key: "assessmentType", label: "Assessment Type" },
							{ key: "attainmentPct", label: "CLO Att (%)", format: "percent" },
							{ key: "yearLevel", label: "Cohort" },
							{ key: "intervention", label: "Intervention (action + date)" },
						],
						emptyText: "No students at risk",
					},
				},
			],
		},
		{
			title: "Part 5: Course-Level CQI Entries (one per CLO below benchmark)",
			description: "One entry per CLO below benchmark.",
			blocks: [
				{
					type: "table",
					table: {
						path: "part5",
						editable: true,
						addable: true,
						removable: true,
						columns: [
							{
								key: "cloCode",
								label: "CLO",
								required: true,
								source: CAR,
							},
							{
								key: "cloDescription",
								label: "CLO Statement",
								readOnly: true,
								source: CAR,
							},
							{
								key: "attainmentPct",
								label: "Attainment",
								format: "percent",
								readOnly: true,
								source: CAR,
							},
							{
								key: "rootCauseCategory",
								label: "Root Cause Category",
								options: [...ROOT_CAUSES],
								required: true,
							},
							{
								key: "intervention",
								label: "Specific Intervention",
								multiline: true,
								required: true,
							},
							{
								key: "owner",
								label: "Named Owner",
								required: true,
							},
							{
								key: "timelineAndKpi",
								label: "Timeline & KPI",
								multiline: true,
								required: true,
							},
						],
						filedColumns: [
							{ key: "cloCode", label: "CLO" },
							{ key: "attainmentPct", label: "Att (%)", format: "percent" },
							{ key: "rootCauseCategory", label: "Root Cause Category" },
							{ key: "intervention", label: "Specific Intervention" },
							{ key: "owner", label: "Named Owner" },
							{ key: "timelineAndKpi", label: "Timeline & KPI" },
						],
						addLabel: "Add CQI entry",
						emptyText: "No CQI entries",
					},
				},
			],
		},
		{
			title: "Part 6: Indirect Evidence Notes",
			blocks: [
				{
					type: "table",
					table: {
						path: "part6.studentExitCrossReferences",
						columns: [
							{
								key: "cloPloCode",
								label: "CLO",
								required: true,
								source: CAR,
							},
							{
								key: "studentAvgPerceived",
								label: "Perceived",
								// NOTE: percent format = numeric input; text would store a string
								// and fail the backend's nullable-number union on save.
								format: "percent",
								source: EXIT_SURVEY,
							},
							{
								key: "directAttainmentPct",
								label: "Direct",
								format: "percent",
								readOnly: true,
								source: CAR,
							},
							{
								key: "facultyNote",
								label: "Aligned or Divergent? / Note",
								multiline: true,
							},
						],
						filedColumns: [
							{ key: "cloPloCode", label: "CLO" },
							{ key: "studentAvgPerceived", label: "Perceived (F16, % 4–5)" },
							{
								key: "directAttainmentPct",
								label: "Direct (%)",
								format: "percent",
							},
							{ key: "facultyNote", label: "Aligned or Divergent?" },
						],
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add indirect comparison",
						emptyText: "No indirect evidence",
					},
				},
				{
					type: "note",
					text: "Teaching strategies: Direct Instruction; Case-Based; Problem-Based; Studio/Lab; Project-Based; Peer Critique; Industry Guest; Flipped; Demonstration; Simulation; Other.",
				},
				{
					type: "fields",
					fields: [
						{ key: "part6.teachingStrategies", label: "Teaching Strategies" },
						{
							key: "part6.facultyReflection",
							label: "Faculty Reflection",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "Part 7: Certification and PC Review",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "part7.facultyCertification",
							label: "Faculty Certified",
							format: "yesNo",
						},
						{ key: "part7.submittedBy", label: "Submitted By", readOnly: true },
						{ key: "part7.receivedBy", label: "Received By", readOnly: true },
						{
							key: "part7.programChairDisposition.accepted",
							label: "Accepted",
							format: "yesNo",
						},
						{
							key: "part7.programChairDisposition.returnReason",
							label: "Return Reason",
							multiline: true,
						},
						{
							key: "part7.programChairDisposition.returnByDate",
							label: "Return By",
							format: "date",
						},
					],
				},
				{
					type: "checklist",
					items: [
						{
							key: "part7.programChairDisposition.cqiEntriesReviewed",
							label: "CQI entries reviewed",
						},
						{
							key: "part7.programChairDisposition.escalationRequired",
							label: "Escalation required",
						},
						{
							key: "part7.programChairDisposition.atRiskListReceived",
							label: "At-risk list received",
						},
					],
				},
				{
					type: "note",
					text: "Program Chair review also records notes to faculty, signature and date filed with AQAU.",
				},
			],
			signatures: [
				{
					role: "Submitted by (Faculty)",
					nameKey: "part7.submittedBy",
				},
				{
					role: "Received by (Program Chair)",
					nameKey: "part7.receivedBy",
				},
			],
		},
	],
};

/** Per-Student PLO Attainment Profile (Program Level). */
export const studentPloProfileLayout: FormLayout = {
	title: "Per-Student PLO Attainment Profile (Program Level)",
	metadata: [
		{ label: "Phase", value: "CHECK" },
		{ label: "Evidence", value: "Direct" },
		{ label: "Deadline", value: "End of term" },
		{ label: "Retention", value: "5 years" },
	],
	approval: "Dean review; AQAU receives.",
	purpose:
		"Compute each student’s PLO attainment from mapped CLO scores, flag any PLO below 70%, and record intervention and referral.",
	sections: [
		{
			title: "1. Program and Term Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{ key: "header.program", label: "Program", source: PROGRAM_MATRIX },
						{
							key: "header.academicYear",
							label: "Academic Year",
							source: PROGRAM_MATRIX,
						},
						{ key: "header.semester", label: "Semester" },
						{ key: "header.cohort", label: "Cohort" },
						{ key: "header.section", label: "Section" },
						{ key: "header.preparedBy", label: "Prepared by" },
						{ key: "header.datePrepared", label: "Date", format: "date" },
						{
							key: "header.rawDataSheetCount",
							label: "No. of Raw Data Sheets",
							readOnly: true,
							source: RAW_DATA,
						},
					],
				},
			],
		},
		{
			title: "2. Computation Guide (Formula 6A)",
			blocks: [
				{
					type: "note",
					text: "Student PLO % = Σ student’s CLO % mapped to the PLO ÷ number of those CLOs. Use N/O when the PLO was not offered.",
				},
			],
		},
		{
			title: "3. PLO–CLO Source Map",
			blocks: [
				{
					type: "table",
					table: {
						path: "sourceMap",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_MATRIX,
							},
							{
								key: "mappedClos",
								label: "Mapped CLOs This Term (Course – CLO)",
								readOnly: true,
								source: CURRICULUM_MAP,
							},
							{
								key: "cloCount",
								label: "No. of CLOs",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
						],
						emptyText: "No PLO–CLO mappings for this term",
					},
				},
			],
		},
		{
			title: "4. Computation Worksheet (one per PLO)",
			blocks: [
				// shortcut: one flat row per student/PLO preserves the renderer’s groupBy support.
				{
					type: "table",
					table: {
						path: "worksheetRows",
						groupBy: "ploCode",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_MATRIX,
							},
							{ key: "rowNo", label: "No.", readOnly: true },
							{
								key: "studentName",
								label: "Student Name",
								readOnly: true,
								source: RAW_DATA,
							},
							{
								key: "studentId",
								label: "Student ID",
								readOnly: true,
								source: RAW_DATA,
							},
							{
								key: "clo1Pct",
								label: "CLO 1",
								format: "percent",
								readOnly: true,
								source: RAW_DATA,
							},
							{
								key: "clo2Pct",
								label: "CLO 2",
								format: "percent",
								readOnly: true,
								source: RAW_DATA,
							},
							{
								key: "clo3Pct",
								label: "CLO 3",
								format: "percent",
								readOnly: true,
								source: RAW_DATA,
							},
							{
								key: "clo4Pct",
								label: "CLO 4",
								format: "percent",
								readOnly: true,
								source: RAW_DATA,
							},
							{
								key: "clo5Pct",
								label: "CLO 5",
								format: "percent",
								readOnly: true,
								source: RAW_DATA,
							},
							{
								key: "sumPct",
								label: "Sum",
								format: "percent",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
							{
								key: "cloCount",
								label: "No. of CLOs",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
							{
								key: "ploAttainmentPct",
								label: "PLO Att (%)",
								format: "percent",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
						],
						filedColumns: [
							{ key: "rowNo", label: "No." },
							{
								key: "student",
								label: "Student Name / ID",
								joinKeys: ["studentName", "studentId"],
							},
							{ key: "clo1Pct", label: "CLO 1" },
							{ key: "clo2Pct", label: "CLO 2" },
							{ key: "clo3Pct", label: "CLO 3" },
							{ key: "clo4Pct", label: "CLO 4" },
							{ key: "clo5Pct", label: "CLO 5" },
							{ key: "sumPct", label: "Sum" },
							{ key: "cloCount", label: "No. of CLOs" },
							{
								key: "ploAttainmentPct",
								label: "PLO Att (%)",
								format: "percent",
							},
						],
						emptyText: "No computation worksheet rows",
					},
				},
			],
		},
		{
			title: "5. Per-Student PLO Profile",
			blocks: [
				{
					type: "table",
					table: {
						path: "students",
						columns: [
							{ key: "rowNo", label: "No.", readOnly: true },
							{
								key: "studentName",
								label: "Student Name",
								readOnly: true,
								source: RAW_DATA,
							},
							{
								key: "studentId",
								label: "Student ID",
								readOnly: true,
								source: RAW_DATA,
							},
							{
								key: "yearLevel",
								label: "Year",
								readOnly: true,
								source: RAW_DATA,
							},
							{
								key: "plo1Pct",
								label: "PLO 1",
								format: "percent",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
							{
								key: "plo2Pct",
								label: "PLO 2",
								format: "percent",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
							{
								key: "plo3Pct",
								label: "PLO 3",
								format: "percent",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
							{
								key: "plo4Pct",
								label: "PLO 4",
								format: "percent",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
							{
								key: "plo5Pct",
								label: "PLO 5",
								format: "percent",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
							{
								key: "plo6Pct",
								label: "PLO 6",
								format: "percent",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
							{
								key: "plo7Pct",
								label: "PLO 7",
								format: "percent",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
							{
								key: "plo8Pct",
								label: "PLO 8",
								format: "percent",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
							{
								key: "status",
								label: "Status",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
							{
								key: "belowPlos",
								label: "Below on PLO",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
						],
						filedColumns: [
							{ key: "rowNo", label: "No." },
							{
								key: "student",
								label: "Student Name / ID",
								joinKeys: ["studentName", "studentId"],
							},
							{ key: "yearLevel", label: "Year" },
							{ key: "plo1Pct", label: "PLO1 … PLO8 (%)" },
							{ key: "status", label: "Status" },
						],
						emptyText: "No student PLO profiles",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "summary.noBelowThreshold",
							label: "No. Below Threshold",
							readOnly: true,
							source: STUDENT_PROFILE,
						},
					],
				},
			],
		},
		{
			title: "6. Intervention and Referral",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "summary.noFlagged",
							label: "No. Flagged",
							readOnly: true,
							source: STUDENT_PROFILE,
						},
						{
							key: "programChairNotes",
							label: "Program Chair Notes",
							multiline: true,
						},
					],
				},
				{
					type: "checklist",
					items: [
						{
							key: "interventionInitiated",
							label: "Intervention initiated",
							source: STUDENT_PROFILE,
						},
					],
				},
				{
					type: "table",
					table: {
						path: "referrals",
						columns: [
							{
								key: "studentName",
								label: "Student",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
							{
								key: "studentId",
								label: "Student ID",
								readOnly: true,
								source: RAW_DATA,
							},
							{
								key: "plosBelow",
								label: "PLO(s) Below",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
							{
								key: "ploAttainmentPct",
								label: "PLO Att (%)",
								format: "percent",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
							{
								key: "lowestContributingClos",
								label: "Lowest Contributing CLO(s)",
								readOnly: true,
								source: RAW_DATA,
							},
							{ key: "intervention", label: "Intervention", multiline: true },
							{ key: "referredTo", label: "Referred To" },
							{ key: "referralDate", label: "Date", format: "date" },
						],
						editable: true,
						emptyText: "No intervention or referral records",
					},
				},
			],
		},
		{
			title: "7. Certification",
			signatures: [
				{
					role: "Prepared by (Program Chair)",
					nameKey: "signatures.programChair.name",
				},
				{ role: "Reviewed by (Dean)", nameKey: "signatures.dean.name" },
				{ role: "Received by (AQAU)", nameKey: "signatures.aqau.name" },
			],
		},
	],
};

/** PLO Attainment Summary (Program Level). */
export const ploAttainmentSummaryLayout: FormLayout = {
	title: "PLO Attainment Summary (Program Level)",
	metadata: [
		{ label: "Phase", value: "CHECK" },
		{ label: "Evidence", value: "Direct" },
		{ label: "Deadline", value: "4 weeks post-term" },
		{ label: "Retention", value: "5 years" },
	],
	approval:
		"Full canonical ladder: Program Chair → Dean → AQAU → VPAA; AQAU receives. Program Chair's own rung is removed for a chair submission.",
	purpose:
		"Consolidate program PLO attainment, assess benchmark and data completeness, and summarize results and required follow-up.",
	sections: [
		{
			title: "1. Program and Term Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "program.code",
							label: "Program Code",
							readOnly: true,
							source: PROGRAM_MATRIX,
						},
						{
							key: "program.name",
							label: "Program",
							readOnly: true,
							source: PROGRAM_MATRIX,
						},
						{
							key: "term.schoolYear",
							label: "Academic Year",
							readOnly: true,
							source: PROGRAM_MATRIX,
						},
						{
							key: "term.semester",
							label: "Semester",
							readOnly: true,
							source: PROGRAM_MATRIX,
						},
						{ key: "programChair", label: "Program Chair" },
						{
							key: "coursesAssessed",
							label: "No. of Courses Assessed",
							readOnly: true,
							source: CAR,
						},
						{
							key: "generatedAt",
							label: "Date of Computation",
							format: "date",
							readOnly: true,
							source: PLO_SUMMARY,
						},
						{ key: "dataSource", label: "Data Source", source: CAR },
						{
							key: "feed.sections",
							label: "Sections Assessed",
							readOnly: true,
							source: PLO_SUMMARY,
						},
						{
							key: "feed.fed",
							label: "Sections Reporting",
							readOnly: true,
							source: PLO_SUMMARY,
						},
					],
				},
			],
		},
		{
			title: "2. PLO Attainment Computation",
			blocks: [
				// shortcut: the stored roll-up is term-scoped; the paper full-year semester columns are not in this payload.
				{
					type: "table",
					table: {
						path: "plos",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_MATRIX,
							},
							{
								key: "ploDescription",
								label: "Statement",
								readOnly: true,
								source: PROGRAM_MATRIX,
							},
							{
								key: "mappedClos",
								label: "Mapped CLOs",
								readOnly: true,
								source: CURRICULUM_MAP,
							},
							{
								key: "targetAttainmentPct",
								label: "Target",
								format: "percent",
								readOnly: true,
								source: PROGRAM_MATRIX,
							},
							{
								key: "attainedPct",
								label: "Attained",
								format: "percent",
								readOnly: true,
								source: PLO_SUMMARY,
							},
							{
								key: "achieved",
								label: "Status",
								format: "yesNo",
								readOnly: true,
								source: PLO_SUMMARY,
							},
							{
								key: "studentsBelowTargetCount",
								label: "Students Below",
								readOnly: true,
								source: PLO_SUMMARY,
							},
							{
								key: "completenessPct",
								label: "Completeness",
								format: "percent",
								readOnly: true,
								source: PLO_SUMMARY,
							},
							{
								key: "rule3Met",
								label: "Completeness Rule",
								format: "yesNo",
								readOnly: true,
								source: PLO_SUMMARY,
							},
						],
						filedColumns: [
							{ key: "ploCode", label: "PLO" },
							{ key: "ploDescription", label: "Statement" },
							{ key: "mappedClos", label: "Mapped CLOs" },
							{ key: "mappedCloCount", label: "No. of CLOs" },
							{ key: "sem1AvgPct", label: "Sem 1 Avg (%)", format: "percent" },
							{ key: "sem2AvgPct", label: "Sem 2 Avg (%)", format: "percent" },
							{
								key: "attainedPct",
								label: "Full-Year Att (%)",
								format: "percent",
							},
							{ key: "achieved", label: "Status" },
						],
						emptyText: "No PLO attainment recorded",
					},
				},
				{
					type: "note",
					text: "The paper full-year table also records Semester 1 average, Semester 2 average and full-year attainment; this payload stores the selected term’s roll-up.",
				},
			],
		},
		{
			title: "3. Narrative Summary",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "summary.averagePct",
							label: "Program Overall",
							format: "percent",
							readOnly: true,
							source: PLO_SUMMARY,
						},
						{
							key: "summary.belowCount",
							label: "PLOs Below Target",
							readOnly: true,
							source: PLO_SUMMARY,
						},
						{
							key: "narrative.plosMetAndWhy",
							label: "PLOs MET and Why",
							multiline: true,
						},
						{
							key: "narrative.plosNotMet",
							label: "PLOs NOT MET, Divergence and Likely Cause",
							multiline: true,
						},
						{
							key: "narrative.year4CohortStatus",
							label: "Year 4 Cohort Status / Consecutive NOT MET",
							multiline: true,
						},
					],
				},
			],
			signatures: [
				{
					role: "Prepared by (Program Chair)",
					nameKey: "signatures.programChair.name",
				},
				{ role: "Received by (Dean)", nameKey: "signatures.dean.name" },
			],
		},
	],
};

/** Cohort PLO Tracking (Program Level). */
export const cohortTrackingLayout: FormLayout = {
	title: "Cohort PLO Tracking (Program Level)",
	metadata: [
		{ label: "Phase", value: "CHECK" },
		{ label: "Evidence", value: "Direct" },
		{ label: "Deadline", value: "End of term, after F24" },
		{ label: "Retention", value: "Permanent" },
	],
	approval: "Dean review; AQAU receives.",
	purpose:
		"Compute cohort PLO attainment from per-student profiles and track longitudinal progress, trends and follow-up.",
	sections: [
		{
			title: "1. Program and Term Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "program.code",
							label: "Program Code",
							readOnly: true,
							source: PROGRAM_MATRIX,
						},
						{
							key: "program.name",
							label: "Program",
							readOnly: true,
							source: PROGRAM_MATRIX,
						},
						{
							key: "header.academicYear",
							label: "Academic Year",
							source: PROGRAM_MATRIX,
						},
						{ key: "header.semester", label: "Semester" },
						{ key: "header.preparedBy", label: "Prepared by" },
						{ key: "header.datePrepared", label: "Date", format: "date" },
						{
							key: "header.profileCount",
							label: "No. of Per-Student PLO Profiles",
							readOnly: true,
							source: STUDENT_PROFILE,
						},
						{
							key: "generatedAt",
							label: "Date Computed",
							format: "date",
							readOnly: true,
							source: COHORT_TRACKING,
						},
					],
				},
				{
					type: "checklist",
					items: [
						{
							key: "completenessMet",
							label: "≥60% data completeness met",
							source: COHORT_TRACKING,
						},
					],
				},
			],
		},
		{
			title: "2. Computation Guide (Formula 8A)",
			blocks: [
				{
					type: "note",
					text: "Cohort PLO % = Σ student PLO % ÷ students in cohort; exclude N/O.",
				},
			],
		},
		{
			title: "3.1–3.4 Cohort Computation (Years 1–4)",
			description:
				"For each PLO record N, sum of student attainment, cohort attainment, number below threshold and target status.",
			blocks: [
				// shortcut: nested term/CLO/PLO rows render as JSON until the layout renderer supports nested tables.
				{
					type: "table",
					table: {
						title: "3.1–3.4 Stored Cohort Terms",
						path: "lines",
						columns: [
							{
								key: "yearLevel",
								label: "Year Level",
								readOnly: true,
								source: COHORT_TRACKING,
							},
							{
								key: "terms",
								label: "Term CLO / PLO Attainment",
								readOnly: true,
								source: STUDENT_PROFILE,
							},
							{
								key: "trend",
								label: "Trend",
								readOnly: true,
								source: COHORT_TRACKING,
							},
							{
								key: "cqiTriggered",
								label: "CQI Triggered",
								format: "yesNo",
								readOnly: true,
								source: COHORT_TRACKING,
							},
						],
						filedColumns: [
							{ key: "ploCode", label: "PLO" },
							{ key: "ploDescription", label: "PLO Statement" },
							{ key: "sumStudentAttPct", label: "Sum of Student Att (%)" },
							{
								key: "attainmentPct",
								label: "Cohort Att (%)",
								format: "percent",
							},
							{ key: "belowThresholdCount", label: "No. Below Threshold" },
							{ key: "achieved", label: "Target Met?" },
						],
						rowPath: "terms.plos",
						groupBy: "yearLevel",
						emptyText: "No cohort computation recorded",
					},
				},
			],
		},
		{
			title: "4. Attainment by Year Level",
			description:
				"The paper grid records each PLO’s Y1–Y4 percentage and I/P/D stage, plus the number of gaps.",
			blocks: [
				{
					type: "table",
					table: {
						title: "Year-Level Cohorts",
						path: "lines",
						columns: [
							{
								key: "yearLevel",
								label: "Year Level",
								readOnly: true,
								source: COHORT_TRACKING,
							},
							{
								key: "terms",
								label: "PLO Attainment by Term",
								readOnly: true,
								source: COHORT_TRACKING,
							},
						],
						emptyText: "No year-level attainment",
					},
				},
				{
					type: "table",
					table: {
						title: "Program-Level PLO Attainment",
						path: "plos",
						columns: [
							{
								key: "termId",
								label: "Term",
								readOnly: true,
								source: COHORT_TRACKING,
							},
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_MATRIX,
							},
							{
								key: "ploDescription",
								label: "PLO Statement",
								readOnly: true,
								source: PROGRAM_MATRIX,
							},
							{
								key: "attainmentPct",
								label: "Attainment",
								format: "percent",
								readOnly: true,
								source: COHORT_TRACKING,
							},
							{
								key: "achieved",
								label: "Achieved",
								format: "yesNo",
								readOnly: true,
								source: COHORT_TRACKING,
							},
						],
						filedColumns: [
							{ key: "ploCode", label: "PLO" },
							{ key: "ploDescription", label: "PLO Statement" },
							{ key: "y1Pct", label: "Y1 %", format: "percent" },
							{ key: "y1Ipd", label: "I/P/D" },
							{ key: "y2Pct", label: "Y2 %", format: "percent" },
							{ key: "y3Pct", label: "Y3 %", format: "percent" },
							{ key: "y4Pct", label: "Y4 %", format: "percent" },
							{ key: "gapsNo", label: "Gaps No." },
						],
						emptyText: "No program-level PLO attainment",
					},
				},
			],
		},
		{
			title: "5. Longitudinal Tracking (one page per entering batch)",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.batchEnteredAcademicYear",
							label: "Batch Entered Academic Year",
						},
						{ key: "header.expectedGraduation", label: "Expected Graduation" },
						{
							key: "header.startingNumber",
							label: "Starting No.",
							readOnly: true,
							source: STUDENT_PROFILE,
						},
					],
				},
				{
					type: "note",
					text: "Track Y1S1, Y1S2, Y2S1, Y2S2, Y3S1, Y3S2, Y4S1 and Y4S2 with the academic year and N for each column; trend is ↑ / → / ↓ (±2 pp).",
				},
				{
					type: "table",
					table: {
						path: "lines",
						columns: [
							{
								key: "yearLevel",
								label: "Year Level",
								readOnly: true,
								source: COHORT_TRACKING,
							},
							{
								key: "terms",
								label: "Longitudinal Term Attainment",
								readOnly: true,
								source: COHORT_TRACKING,
							},
							{
								key: "trend",
								label: "Trend",
								readOnly: true,
								source: COHORT_TRACKING,
							},
						],
						filedColumns: [
							{ key: "ploCode", label: "PLO" },
							{ key: "ploDescription", label: "PLO Statement" },
							{ key: "y1s1", label: "Y1S1", format: "percent" },
							{ key: "y1s2", label: "Y1S2", format: "percent" },
							{ key: "y2s1", label: "Y2S1", format: "percent" },
							{ key: "y2s2", label: "Y2S2", format: "percent" },
							{ key: "y3s1", label: "Y3S1", format: "percent" },
							{ key: "y3s2", label: "Y3S2", format: "percent" },
							{ key: "y4s1", label: "Y4S1", format: "percent" },
							{ key: "y4s2", label: "Y4S2", format: "percent" },
							{ key: "trend", label: "Trend" },
						],
						emptyText: "No longitudinal tracking recorded",
						filedPath: "plos",
					},
				},
			],
		},
		{
			title: "6. Analysis and Action Plan",
			blocks: [
				{
					type: "note",
					text: "Analyze PLOs below target, falling or flat trends and possible causes.",
				},
				{
					type: "table",
					table: {
						path: "actionPlan",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: COHORT_TRACKING,
							},
							{
								key: "yearLevel",
								label: "Year Level",
								readOnly: true,
								source: COHORT_TRACKING,
							},
							{ key: "finding", label: "Finding", multiline: true },
							{
								key: "action",
								label: "Action",
								multiline: true,
								source: CQI_PLAN,
							},
							{
								key: "personResponsible",
								label: "Person Responsible",
								source: CQI_PLAN,
							},
							{ key: "timeline", label: "Timeline", source: CQI_PLAN },
						],
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add action",
						emptyText: "No cohort actions",
					},
				},
				{
					type: "table",
					table: {
						title: "CQI Follow-Up Annotations",
						path: "annotations",
						columns: [
							{
								key: "yearLevel",
								label: "Year Level",
								readOnly: true,
								source: COHORT_TRACKING,
							},
							{
								key: "termId",
								label: "Term",
								readOnly: true,
								source: COHORT_TRACKING,
							},
							{
								key: "cloCode",
								label: "CLO",
								readOnly: true,
								source: COHORT_TRACKING,
							},
							{
								key: "cqiFlag",
								label: "CQI Flag",
								format: "yesNo",
							},
							{
								key: "followUp",
								label: "Follow-Up",
								multiline: true,
							},
						],
						editable: true,
						emptyText: "No cohort annotations",
					},
				},
			],
		},
		{
			title: "7. Certification",
			signatures: [
				{
					role: "Prepared by (Program Chair)",
					nameKey: "signatures.programChair.name",
				},
				{ role: "Reviewed by (Dean)", nameKey: "signatures.dean.name" },
				{ role: "Received by (AQAU)", nameKey: "signatures.aqau.name" },
			],
		},
	],
};

/** PLO Attainment Report with Gap Analysis Matrix (by Cohort). */
export const ploGapAnalysisLayout: FormLayout = {
	title: "PLO Attainment Report with Gap Analysis Matrix (by Cohort)",
	metadata: [
		{ label: "Phase", value: "CHECK → ACT" },
		{ label: "Evidence", value: "Direct + Indirect (two-signal rule)" },
		{ label: "Deadline", value: "End of term" },
		{ label: "Retention", value: "5 years" },
	],
	approval:
		'Up to VPAA ("Noted by"). Note: the header\'s route lists only Dean → AQAU, but the signature block includes VPAA.',
	purpose:
		"Compare direct and indirect PLO evidence by cohort, identify gaps and divergence, analyze root causes and recommend CQI or escalation.",
	sections: [
		{
			title: "1. Program and Report Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "program.code",
							label: "Program Code",
							readOnly: true,
							source: PROGRAM_MATRIX,
						},
						{
							key: "program.name",
							label: "Program",
							readOnly: true,
							source: PROGRAM_MATRIX,
						},
						{
							key: "term.schoolYear",
							label: "Academic Year",
							readOnly: true,
							source: PROGRAM_MATRIX,
						},
						{
							key: "term.semester",
							label: "Term",
							readOnly: true,
							source: PROGRAM_MATRIX,
						},
						{ key: "header.preparedBy", label: "Prepared by" },
						{ key: "header.datePrepared", label: "Date", format: "date" },
					],
				},
				{
					type: "checklist",
					items: [
						{ key: "header.cohorts.y1", label: "Y1", source: COHORT_TRACKING },
						{ key: "header.cohorts.y2", label: "Y2", source: COHORT_TRACKING },
						{ key: "header.cohorts.y3", label: "Y3", source: COHORT_TRACKING },
						{ key: "header.cohorts.y4", label: "Y4", source: COHORT_TRACKING },
						{ key: "header.cohorts.y5", label: "Y5", source: COHORT_TRACKING },
						{
							key: "header.cohorts.graduating",
							label: "Graduating",
							source: COHORT_TRACKING,
						},
					],
				},
				{
					type: "checklist",
					items: [
						{
							key: "header.sources.ploAttainmentSummary",
							label: PLO_SUMMARY,
							source: PLO_SUMMARY,
						},
						{
							key: "header.sources.cohortTracking",
							label: COHORT_TRACKING,
							source: COHORT_TRACKING,
						},
						{
							key: "header.sources.studentExitSurvey",
							label: EXIT_SURVEY,
							source: EXIT_SURVEY,
						},
						{
							key: "header.sources.alumniAttainmentSurvey",
							label: ALUMNI_SURVEY,
							source: ALUMNI_SURVEY,
						},
						{
							key: "header.sources.alumniTracer",
							label: ALUMNI_TRACER,
							source: ALUMNI_TRACER,
						},
						{
							key: "header.sources.courseAssessmentReports",
							label: CAR,
							source: CAR,
						},
						{
							key: "header.sources.studentPloProfiles",
							label: STUDENT_PROFILE,
							source: STUDENT_PROFILE,
						},
					],
				},
			],
		},
		{
			title: "2. Computation and Decision Guide",
			blocks: [
				{
					type: "note",
					text: "Status = Direct vs ≥70% target. Indirect (≥80%) only sets the CQI action. Gap = Target − Direct. Divergence = |Direct − Indirect|; ≥20 pp is flagged. Use Direct only if indirect response rate is <60%.",
				},
				{
					type: "table",
					table: {
						title: "Consecutive NOT MET Actions",
						staticRows: [
							{
								consecutiveNotMet: "1st",
								requiredAction: "CQI intervention",
								formAndOwner: `${CQI_PLAN} — Program Chair`,
							},
							{
								consecutiveNotMet: "2nd",
								requiredAction: "Enhanced Monitoring; Dean notified",
								formAndOwner: `${CQI_PLAN} — Program Chair and Dean`,
							},
							{
								consecutiveNotMet: "3rd",
								requiredAction: "Systemic gap escalation",
								formAndOwner: `Systemic Gap Report and Corrective and Preventive Action (CAPA) Plan — PAC and VPAA`,
							},
						],
						columns: [
							{ key: "consecutiveNotMet", label: "Consecutive NOT MET" },
							{ key: "requiredAction", label: "Required Action" },
							{ key: "formAndOwner", label: "Form / Owner" },
						],
					},
				},
			],
		},
		{
			title: "3. Gap Analysis Matrix (one per cohort)",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.indirectResponseRatePct",
							label: "Indirect Response Rate",
							format: "percent",
							readOnly: true,
							source: `${EXIT_SURVEY}; ${ALUMNI_TRACER}`,
						},
					],
				},
				// shortcut: the stored summary keeps cohort values nested; the paper’s two-signal columns are not separate payload fields.
				{
					type: "table",
					table: {
						path: "plos",
						columns: GAP_PLO_COLUMNS,
						filedColumns: [
							{ key: "ploCode", label: "PLO" },
							{ key: "ipdStage", label: "I-P-D" },
							{ key: "targetPct", label: "Target %" },
							{ key: "attainmentPct", label: "Direct %", format: "percent" },
							{ key: "indirectPct", label: "Indirect %", format: "percent" },
							{ key: "twoSignalResult", label: "Two-Signal Result" },
							{ key: "gapPp", label: "Gap (pp)" },
							{ key: "flag", label: "⚑" },
							{ key: "status", label: "Status" },
							{ key: "consecutiveNotMet", label: "Consec. NOT MET" },
							{ key: "remarks", label: "Remarks" },
						],
						filedPath: "gapRows",
						emptyText: "No PLO cohort status recorded",
					},
				},
				{
					type: "note",
					text: "The paper matrix records I/P/D, target, direct, indirect, two-signal result, gap, divergence flag, status, consecutive NOT MET and remarks for each PLO/cohort.",
				},
			],
		},
		{
			title: "4. Direct Attainment Summary (All Cohorts)",
			blocks: [
				{
					type: "table",
					table: {
						path: "plos",
						columns: GAP_PLO_COLUMNS,
						filedColumns: [
							{ key: "ploCode", label: "PLO" },
							{
								key: "y1",
								label: "Y1 % / IPD",
								arrayMatch: {
									path: "cohorts",
									key: "cohortYearLevel",
									value: 1,
									fields: ["attainmentPct"],
									joinWith: " ",
								},
								readOnly: true,
							},
							{
								key: "y2",
								label: "Y2 % / IPD",
								arrayMatch: {
									path: "cohorts",
									key: "cohortYearLevel",
									value: 2,
									fields: ["attainmentPct"],
									joinWith: " ",
								},
								readOnly: true,
							},
							{
								key: "y3",
								label: "Y3 % / IPD",
								arrayMatch: {
									path: "cohorts",
									key: "cohortYearLevel",
									value: 3,
									fields: ["attainmentPct"],
									joinWith: " ",
								},
								readOnly: true,
							},
							{
								key: "y4",
								label: "Y4 % / IPD",
								arrayMatch: {
									path: "cohorts",
									key: "cohortYearLevel",
									value: 4,
									fields: ["attainmentPct"],
									joinWith: " ",
								},
								readOnly: true,
							},
							{
								key: "graduating",
								label: "Graduating % / IPD",
								arrayMatch: {
									path: "cohorts",
									key: "cohortYearLevel",
									value: 5,
									fields: ["attainmentPct"],
									joinWith: " ",
								},
								readOnly: true,
							},
							{ key: "notMetCohorts", label: "Cohorts NOT MET" },
							{ key: "flagCount", label: "⚑ Count" },
						],
						emptyText: "No direct attainment summary",
					},
				},
				{
					type: "note",
					text: "Summarize Y1–Y4 and graduating attainment with I/P/D, cohorts NOT MET and divergence count.",
				},
			],
		},
		{
			title: "5. Root-Cause Analysis",
			blocks: [
				{
					type: "table",
					table: {
						path: "gapRows",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_MATRIX,
							},
							{
								key: "ploDescription",
								label: "PLO Statement",
								readOnly: true,
								source: PROGRAM_MATRIX,
							},
							{
								key: "cohortYearLevel",
								label: "Cohort",
								readOnly: true,
								source: GAP_ANALYSIS,
							},
							{
								key: "attainmentPct",
								label: "Direct Attainment",
								format: "percent",
								readOnly: true,
								source: GAP_ANALYSIS,
							},
							{
								key: "rootCauseCategory",
								label: "Root-Cause Category",
								options: [...ROOT_CAUSES],
							},
							{
								key: "rootCauseAnalysis",
								label: "Root-Cause Analysis / Evidence",
								multiline: true,
							},
							{ key: "namedOwner", label: "Named Owner" },
							{
								key: "cqiActionPlanEntryId",
								label: "CQI Entry",
								readOnly: true,
								source: CQI_PLAN,
							},
						],
						filedColumns: [
							{ key: "ploCode", label: "PLO" },
							{ key: "cohortYearLevel", label: "Cohort" },
							{ key: "gapSource", label: "Gap Source" },
							{ key: "sourceClosCourses", label: "Source CLOs / Courses" },
							{ key: "rootCauseCategory", label: "Root-Cause Category" },
							{ key: "rootCauseAnalysis", label: "Evidence" },
						],
						editable: true,
						emptyText: "No gap rows",
					},
				},
				{
					type: "note",
					text: "For each gap identify whether the source is Direct, Indirect or Both, list source CLOs/courses and cite supporting evidence.",
				},
			],
		},
		{
			title: "6. Recommended CQI Interventions",
			blocks: [
				{
					type: "table",
					table: {
						path: "interventions",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: GAP_ANALYSIS,
							},
							{
								key: "cohortYearLevel",
								label: "Cohort",
								readOnly: true,
								source: GAP_ANALYSIS,
							},
							{
								key: "intervention",
								label: "Intervention",
								multiline: true,
								source: CQI_PLAN,
							},
							{ key: "kpi", label: "KPI", source: CQI_PLAN },
							{
								key: "personResponsible",
								label: "Person Responsible",
								source: CQI_PLAN,
							},
							{ key: "timeline", label: "Timeline", source: CQI_PLAN },
							{
								key: "escalation",
								label: "Escalation",
								options: [
									"CQI",
									"Enhanced Monitoring",
									"Systemic Gap Escalation",
								],
							},
							{
								key: "cqiActionPlanEntryNo",
								label: "CQI Action Plan Entry No.",
								readOnly: true,
								source: CQI_PLAN,
							},
						],
						filedColumns: [
							{ key: "ploCode", label: "PLO" },
							{ key: "cohortYearLevel", label: "Cohort" },
							{ key: "intervention", label: "Intervention" },
							{ key: "kpi", label: "KPI" },
							{ key: "personResponsible", label: "Person Responsible" },
							{ key: "timeline", label: "Timeline" },
							{ key: "escalation", label: "Escalation" },
							{ key: "cqiActionPlanEntryNo", label: "F28 Entry No." },
						],
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add intervention",
						emptyText: "No recommended interventions",
					},
				},
			],
		},
		{
			title: "7. Summary of Findings",
			blocks: [
				{
					type: "note",
					text: "Report total results, number NOT MET, number of divergence flags, number escalated to Systemic Gap Report, key findings and comparison with the previous term.",
				},
				{
					type: "fields",
					fields: [
						{
							key: "programChairSummary",
							label: "Program Chair Summary",
							multiline: true,
							source: GAP_ANALYSIS,
						},
					],
				},
			],
		},
		{
			title: "8. Certification",
			signatures: [
				{
					role: "Prepared by (Program Chair)",
					nameKey: "signatures.programChair.name",
				},
				{ role: "Reviewed by (Dean)", nameKey: "signatures.dean.name" },
				{ role: "Noted by (VPAA)", nameKey: "signatures.vpaa.name" },
				{ role: "Received by (AQAU)", nameKey: "signatures.aqau.name" },
			],
		},
	],
};

/** CQI Action Plan (One Entry per PLO/Cohort Gap). */
export const cqiActionPlanLayout: FormLayout = {
	title: "CQI Action Plan (One Entry per PLO/Cohort Gap)",
	metadata: [
		{ label: "Phase", value: "ACT" },
		{ label: "Evidence", value: "Direct" },
		{ label: "Deadline", value: "Within 4 weeks after CAR submission" },
		{ label: "Retention", value: "5 years" },
	],
	approval: "Dean approval, before the next term opens.",
	purpose:
		"Translate PLO/cohort gaps and course assessment evidence into owned, measurable interventions, then track implementation and attainment.",
	sections: [
		{
			title: "1. Program and Term Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "program.code",
							label: "Program Code",
							readOnly: true,
							source: PROGRAM_MATRIX,
						},
						{
							key: "program.name",
							label: "Program",
							readOnly: true,
							source: PROGRAM_MATRIX,
						},
						{
							key: "term.schoolYear",
							label: "Academic Year",
							readOnly: true,
							source: PROGRAM_MATRIX,
						},
						{
							key: "term.semester",
							label: "Semester",
							readOnly: true,
							source: PROGRAM_MATRIX,
						},
						{ key: "header.programChair", label: "Program Chair" },
						{
							key: "header.entryCount",
							label: "No. of CQI Entries",
							readOnly: true,
							source: CQI_PLAN,
						},
						{
							key: "header.carsExpected",
							label: "CARs Expected",
							readOnly: true,
							source: "↪ F05",
						},
						{
							key: "header.carsReceived",
							label: "CARs Received",
							readOnly: true,
							source: CAR,
						},
						{
							key: "header.carsOnTime",
							label: "CARs On Time",
							readOnly: true,
							source: CAR,
						},
						{
							key: "header.deanApprovalDate",
							label: "Dean Approval Date",
							format: "date",
						},
						{
							key: "header.dateDistributed",
							label: "Date Distributed",
							format: "date",
						},
						{
							key: "header.nextReview",
							label: "Next Review",
							format: "date",
						},
					],
				},
			],
		},
		{
			title: "2. CAR Source Register",
			blocks: [
				{
					type: "table",
					table: {
						path: "carSourceRegister",
						columns: [
							{
								key: "courseCode",
								label: "Course Code",
								readOnly: true,
								source: CAR,
							},
							{ key: "title", label: "Title", readOnly: true, source: CAR },
							{ key: "faculty", label: "Faculty", readOnly: true, source: CAR },
							{ key: "yearLevel", label: "Year", readOnly: true, source: CAR },
							{
								key: "dateSubmitted",
								label: "Date Submitted",
								format: "date",
								readOnly: true,
								source: CAR,
							},
							{
								key: "cloCount",
								label: "No. CLOs",
								readOnly: true,
								source: CAR,
							},
							{
								key: "notMetCloCount",
								label: "No. NOT MET",
								readOnly: true,
								source: CAR,
							},
							{
								key: "atRiskCount",
								label: "No. At-Risk",
								readOnly: true,
								source: CAR,
							},
							{
								key: "part5Done",
								label: "Part 5 Done?",
								format: "yesNo",
								readOnly: true,
								source: CAR,
							},
							{
								key: "divergenceFlag",
								label: "Divergence Flag",
								format: "yesNo",
								readOnly: true,
								source: CAR,
							},
						],
						emptyText: "No course assessment reports listed",
					},
				},
			],
		},
		{
			title: "3. CLO Gap Consolidation (CLO gap = 70 − weighted avg)",
			description: "CLO gap = 70 − weighted average.",
			blocks: [
				{
					type: "table",
					table: {
						path: "cloGapConsolidation",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: GAP_ANALYSIS,
							},
							{
								key: "cohortYearLevel",
								label: "Cohort",
								readOnly: true,
								source: GAP_ANALYSIS,
							},
							{
								key: "courseClo",
								label: "Course – CLO",
								readOnly: true,
								source: CAR,
							},
							{
								key: "ipdStage",
								label: "I-P-D",
								readOnly: true,
								source: CURRICULUM_MAP,
							},
							{
								key: "weightedAvgPct",
								label: "Weighted Avg (%)",
								format: "percent",
								readOnly: true,
								source: CAR,
							},
							{
								key: "gapPp",
								label: "Gap (pp)",
								suffix: "pp",
								readOnly: true,
								source: CQI_PLAN,
							},
							{
								key: "weakestAssessmentType",
								label: "Weakest Assessment Type",
								readOnly: true,
								source: CAR,
							},
							{
								key: "atRiskStudents",
								label: "At-Risk Students",
								readOnly: true,
								source: CAR,
							},
							{
								key: "rootCauseCategory",
								label: "Root Cause (1–6)",
								options: [...ROOT_CAUSES],
								readOnly: true,
								source: CAR,
							},
							{
								key: "cqiActionPlanEntryNo",
								label: "CQI Entry No.",
								readOnly: true,
								source: CQI_PLAN,
							},
							{ key: "remarks", label: "Remarks", multiline: true },
						],
						filedColumns: [
							{ key: "ploCode", label: "PLO" },
							{ key: "cohortYearLevel", label: "Cohort" },
							{ key: "courseClo", label: "Course – CLO" },
							{ key: "ipdStage", label: "I-P-D" },
							{
								key: "weightedAvgPct",
								label: "Weighted Avg (%)",
								format: "percent",
							},
							{ key: "gapPp", label: "Gap (pp)" },
							{
								key: "weakestAssessmentType",
								label: "Weakest Assessment Type",
							},
							{ key: "atRiskStudents", label: "At-Risk Students" },
							{ key: "rootCauseCategory", label: "Root Cause (1–6)" },
							{ key: "cqiActionPlanEntryNo", label: "F28 Entry No." },
							{ key: "remarks", label: "Remarks" },
						],
						editable: true,
						emptyText: "No CLO gaps consolidated",
					},
				},
			],
		},
		{
			title: "4. Root-Cause Category Guide",
			blocks: [
				{
					type: "table",
					table: {
						staticRows: ROOT_CAUSE_GUIDE_ROWS,
						columns: [
							{ key: "category", label: "Category" },
							{ key: "typicalCauses", label: "Typical Causes" },
							{ key: "carEvidence", label: "CAR Evidence" },
						],
					},
				},
			],
		},
		{
			title: "5. CQI Action Plan Entries",
			blocks: [
				{
					type: "note",
					text: "Each entry records the PLO/cohort, CAR evidence, attainment/gap and escalation, root cause, specific intervention, named owner, timeline and KPI with its measurement source.",
				},
				{
					type: "table",
					table: {
						path: "entries",
						columns: [
							{
								key: "id",
								label: "Entry No.",
								readOnly: true,
								source: CQI_PLAN,
							},
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: GAP_ANALYSIS,
							},
							{
								key: "ploDescription",
								label: "PLO Statement",
								readOnly: true,
								source: PROGRAM_MATRIX,
							},
							{
								key: "cohortYearLevel",
								label: "Cohort",
								readOnly: true,
								source: GAP_ANALYSIS,
							},
							{ key: "evidenceSource", label: "CAR Evidence", source: CAR },
							{
								key: "priorAttainmentPct",
								label: "Prior Attainment",
								format: "percent",
								readOnly: true,
								source: GAP_ANALYSIS,
							},
							{
								key: "rootCauseCategory",
								label: "Root Cause",
								options: [...ROOT_CAUSES],
							},
							{
								key: "intervention",
								label: "Specific Intervention",
								multiline: true,
							},
							{ key: "owner", label: "Named Owner" },
							{ key: "ownerRole", label: "Owner Role" },
							{
								key: "timelineAndKpi",
								label: "Timeline & KPI",
								multiline: true,
							},
							{
								key: "status",
								label: "Plan Status",
								readOnly: true,
								source: CQI_PLAN,
							},
						],
						filedColumns: [
							{ key: "id", label: "Entry No." },
							{
								key: "ploCohort",
								label: "PLO & Cohort",
								joinKeys: ["ploCode", "cohortYearLevel"],
								joinWith: " · ",
							},
							{ key: "evidenceSource", label: "CAR Evidence" },
							{
								key: "attainment",
								label: "Att / Gap & Escalation",
								joinKeys: ["priorAttainmentPct", "escalation"],
								joinWith: " · ",
							},
							{ key: "rootCauseCategory", label: "Root Cause" },
							{ key: "intervention", label: "Specific Intervention" },
							{
								key: "owner",
								label: "Named Owner (name + role)",
								joinKeys: ["owner", "ownerRole"],
							},
							{ key: "timelineAndKpi", label: "Timeline & KPI" },
						],
						editable: true,
						emptyText: "No CQI action entries",
					},
				},
			],
		},
		{
			title: "6. Completion Tracking (end of following cycle)",
			blocks: [
				{
					type: "table",
					table: {
						path: "entries",
						columns: [
							{
								key: "id",
								label: "Entry No.",
								readOnly: true,
								source: CQI_PLAN,
							},
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: CQI_PLAN,
							},
							{
								key: "cohortYearLevel",
								label: "Cohort",
								readOnly: true,
								source: CQI_PLAN,
							},
							{
								key: "interventionImplemented",
								label: "Implemented?",
								options: ["yes", "partial", "no"],
							},
							{ key: "evidence", label: "Evidence", multiline: true },
							{
								key: "priorAttainmentPct",
								label: "Prior (%)",
								format: "percent",
								readOnly: true,
								source: COHORT_TRACKING,
							},
							{
								key: "currentAttainmentPct",
								label: "Current (%)",
								format: "percent",
								source: COHORT_TRACKING,
							},
							{
								key: "changePp",
								label: "Change (pp)",
								suffix: "pp",
								readOnly: true,
								source: CQI_PLAN,
							},
							{
								key: "kpiMet",
								label: "KPI Met?",
								format: "yesNo",
								readOnly: true,
								source: CQI_PLAN,
							},
							{
								key: "loopStatus",
								label: "Loop Status",
								readOnly: true,
								source: CTL_REPORT,
							},
							{
								key: "status",
								label: "Plan Status",
								readOnly: true,
								source: CQI_PLAN,
							},
							{ key: "evidenceSource", label: "CAR Evidence", source: CAR },
							{
								key: "rootCauseCategory",
								label: "Root Cause",
								options: [...ROOT_CAUSES],
							},
							{
								key: "intervention",
								label: "Specific Intervention",
								multiline: true,
							},
							{ key: "owner", label: "Named Owner" },
							{ key: "ownerRole", label: "Owner Role" },
							{
								key: "timelineAndKpi",
								label: "Timeline & KPI",
								multiline: true,
							},
							{
								key: "ploDescription",
								label: "PLO Statement",
								readOnly: true,
								source: PROGRAM_MATRIX,
							},
						],
						filedColumns: [
							{ key: "id", label: "Entry No." },
							{ key: "ploCode", label: "PLO" },
							{ key: "cohortYearLevel", label: "Cohort" },
							{ key: "interventionImplemented", label: "Implemented?" },
							{ key: "evidence", label: "Evidence" },
							{
								key: "priorAttainmentPct",
								label: "Prior (%)",
								format: "percent",
							},
							{
								key: "currentAttainmentPct",
								label: "Current (%)",
								format: "percent",
							},
							{ key: "changePp", label: "Change (pp)" },
							{ key: "kpiMet", label: "KPI Met?" },
							{ key: "loopStatus", label: "Loop Status" },
						],
						editable: true,
						emptyText: "No completion tracking recorded",
					},
				},
			],
		},
		{
			title: "7. Dean's Review Checklist (each ☐Yes ☐No)",
			blocks: [
				{
					type: "checklist",
					items: [
						{
							key: "deanReview.allCarsReceived",
							label: "All CARs received and listed",
							source: CAR,
						},
						{
							key: "deanReview.everyNotMetCloTraced",
							label: "Every NOT MET CLO traced to an entry",
							source: CAR,
						},
						{
							key: "deanReview.specificActionOwnerDates",
							label: "Specific action, named owner and dates",
						},
						{
							key: "deanReview.measurableKpiWithSource",
							label: "Measurable KPI with measurement source",
						},
						{
							key: "deanReview.rootCauseSupported",
							label: "Root cause supported by evidence",
						},
						{
							key: "deanReview.escalationCorrect",
							label: "Escalation level correct",
						},
						{
							key: "deanReview.carriedOverEntriesUpdated",
							label: "Carried-over entries updated",
						},
					],
				},
				{
					type: "fields",
					fields: [
						{
							key: "deanReview.decision",
							label: "Decision",
							options: ["Approved", "Approved with Revisions", "Returned"],
						},
						{
							key: "deanReview.resubmitBy",
							label: "Resubmit By",
							format: "date",
						},
						{
							key: "deanReview.comments",
							label: "Dean’s Comments",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "8. Certification",
			signatures: [
				{
					role: "Prepared by (Program Chair)",
					nameKey: "signatures.programChair.name",
				},
				{ role: "Approved by (Dean)", nameKey: "signatures.dean.name" },
				{ role: "Received by (AQAU)", nameKey: "signatures.aqau.name" },
			],
		},
	],
};
