/**
 * Submission layouts, one entry per form code that has a defined field
 * structure. Section titles come from the manual; keys are the exact paths the
 * form's own payload stores, so the read-only view and the edit screen show the
 * same record.
 *
 * Codes without an entry fall back to `genericFiledLayout` from stored data —
 * add a layout when the form's payload shape is stable.
 */

import type { Column, FormLayout } from "./types";

/** A record (`{ a: true }`) rendered as an Item / Value table. */
const RECORD_COLUMNS: Column[] = [
	{ key: "key", label: "Item" },
	{ key: "value", label: "Value" },
];

const CHECKLIST_RECORD_COLUMNS: Column[] = [
	{ key: "key", label: "Item", readOnly: true },
	{ key: "value", label: "Included", format: "yesNo" },
];

const NARRATIVE_RECORD_COLUMNS: Column[] = [
	{ key: "key", label: "Item", readOnly: true },
	{ key: "value", label: "Narrative", multiline: true },
];

/** A single criterion-attainment table, reused by the four CAR assessment types. */
const CAR_ATTAINMENT_COLUMNS: Column[] = [
	{ key: "cloCode", label: "CLO" },
	{ key: "cloDescription", label: "CLO Statement" },
	{ key: "attainmentPct", label: "Attainment", format: "percent" },
	{ key: "belowBenchmark", label: "Below Benchmark", format: "yesNo" },
];

// ---------------------------------------------------------------------------
// PLAN
// ---------------------------------------------------------------------------

/** CLO-PLO Curriculum Map with I-P-D. */
export const curriculumMapLayout: FormLayout = {
	title: "CLO-PLO Curriculum Map with I-P-D",
	sections: [
		{
			title: "Program Identification",
			description:
				"Program, academic year and revision details carried from the program's VMG record.",
		},
		{
			title: "PLO Directory",
			tables: [
				{
					path: "directoryRows",
					columns: [
						{ key: "ploCode", label: "PLO" },
						{ key: "statement", label: "PLO Statement" },
						{ key: "evidenceSources", label: "Primary Evidence Source" },
						{ key: "dStageCourse", label: "First D-Stage Course" },
						{ key: "validationStatus", label: "PAC Validation" },
					],
					emptyText: "No PLOs recorded",
				},
			],
		},
		{
			title: "Course-CLO-PLO Map (I-P-D)",
			tables: [
				{
					path: "courseRows",
					columns: [
						{ key: "yearLevel", label: "Year" },
						{ key: "courseCode", label: "Course" },
						{ key: "courseTitle", label: "Title" },
						{ key: "cells", label: "CLO / Stage per PLO" },
					],
					emptyText: "No courses mapped",
				},
			],
		},
		{
			title: "PLO Coverage Check",
			tables: [{ path: "coverageCheck", columns: RECORD_COLUMNS }],
		},
	],
};

/** Assessment Calendar with Cohort Tracking Milestones. */
export const assessmentCalendarLayout: FormLayout = {
	title: "Assessment Calendar with Cohort Tracking Milestones",
	sections: [
		{
			title: "Program and Academic Year",
			description:
				"Program chair and filing dates carried from the program record.",
		},
		{
			title: "Calendar Milestones",
			tables: [
				{
					path: "events",
					editable: true,
					addable: true,
					removable: true,
					addLabel: "Add program milestone",
					groupBy: "section",
					groupLabels: {
						semester1: "Semester 1",
						annual_and_semester2: "Annual and Semester 2",
						program_specific: "Program-Specific",
					},
					readOnlyWhenTrue: "isTemplate",
					columns: [
						{ key: "periodWeeks", label: "Weeks" },
						{ key: "activity", label: "Activity" },
						{ key: "cohortYears", label: "Cohorts" },
						{ key: "responsibleParty", label: "Responsible" },
						{ key: "outputForms", label: "Output / Forms" },
					],
					emptyText: "No milestones recorded",
				},
			],
		},
	],
};

// ---------------------------------------------------------------------------
// DO / CHECK
// ---------------------------------------------------------------------------

/** Mid-Cycle CLO Attainment Summary by Year-Level Cohort. */
export const midCycleAttainmentLayout: FormLayout = {
	title: "Mid-Cycle CLO Attainment Summary by Year-Level Cohort",
	sections: [
		{
			title: "Course and Assessment Information",
			fields: [
				{ key: "header.courseCode", label: "Course Code" },
				{ key: "header.courseTitle", label: "Course Title" },
				{ key: "header.program", label: "Program" },
				{ key: "header.academicYear", label: "Academic Year" },
				{ key: "header.semester", label: "Semester" },
				{ key: "header.section", label: "Section" },
				{ key: "header.yearLevelCohort", label: "Year-Level Cohort" },
				{ key: "header.assessmentWeek", label: "Assessment Week" },
				{ key: "header.periodCovered", label: "Period Covered" },
				{
					key: "header.dateAdministered",
					label: "Date Administered",
					format: "date",
				},
				{ key: "header.facultyName", label: "Faculty" },
				{
					key: "header.studentCountEnrolled",
					label: "Students Enrolled",
				},
				{
					key: "header.dateSubmittedToPc",
					label: "Date Submitted to Program Chair",
					format: "date",
				},
			],
		},
		{
			title: "CLO Attainment by Cohort",
			tables: [
				{
					path: "cohortRows",
					editable: true,
					addable: true,
					removable: true,
					columns: [
						{ key: "yearLevel", label: "Year" },
						{ key: "cloCode", label: "CLO" },
						{ key: "cloDescription", label: "CLO Statement" },
						{ key: "attainmentPct", label: "Attainment", format: "percent" },
						{ key: "benchmarkPct", label: "Benchmark", format: "percent" },
						{ key: "status", label: "Status" },
						{ key: "studentCount", label: "Students" },
						{ key: "belowTargetCount", label: "Below Target" },
					],
					emptyText: "No CLO attainment recorded",
				},
			],
		},
	],
};

/** CLO Achievement Perception Survey Tabulation per Course. */
export const cloPerceptionSurveyLayout: FormLayout = {
	title: "CLO Achievement Perception Survey Tabulation per Course",
	sections: [
		{
			title: "Course and Survey Details",
			fields: [
				{ key: "header.courseCode", label: "Course Code" },
				{ key: "header.courseTitle", label: "Course Title" },
				{ key: "header.academicYear", label: "Academic Year" },
				{ key: "header.semester", label: "Semester" },
				{ key: "header.section", label: "Section" },
				{ key: "header.yearLevelCohort", label: "Year-Level Cohort" },
				{
					key: "header.dateAdministered",
					label: "Date Administered",
					format: "date",
				},
				{ key: "header.totalRespondents", label: "Respondents" },
				{ key: "header.responseRatePct", label: "Response Rate", suffix: "%" },
			],
		},
		{
			title: "Perception Tabulation",
			description:
				"Counts of Strongly Agree to Strongly Disagree per CLO, beside the direct attainment.",
			tables: [
				{
					path: "cloRows",
					editable: true,
					addable: true,
					removable: true,
					addLabel: "Add CLO row",
					columns: [
						{ key: "cloCode", label: "CLO" },
						{ key: "statement", label: "CLO Statement" },
						{ key: "rating5Count", label: "SA" },
						{ key: "rating4Count", label: "A" },
						{ key: "rating3Count", label: "N" },
						{ key: "rating2Count", label: "D" },
						{ key: "rating1Count", label: "SD" },
						{
							key: "directAttainmentPct",
							label: "Direct Attainment",
							format: "percent",
						},
					],
					emptyText: "No responses tallied",
				},
			],
		},
		{
			title: "Divergence Notes",
			fields: [{ key: "divergenceNotes", label: "Notes" }],
		},
	],
};

/** Course Assessment Report (CAR). */
export const courseAssessmentReportLayout: FormLayout = {
	title: "Course Assessment Report (CAR)",
	sections: [
		{
			title: "Course and Faculty Information",
			fields: [
				{ key: "part1.courseCode", label: "Course Code" },
				{ key: "part1.courseTitle", label: "Course Title" },
				{ key: "part1.programCode", label: "Program Code" },
				{ key: "part1.programName", label: "Program" },
				{ key: "part1.schoolYear", label: "Academic Year" },
				{ key: "part1.semester", label: "Semester" },
				{ key: "part1.sectionCode", label: "Section" },
				{ key: "part1.yearLevel", label: "Year Level" },
				{ key: "part1.term", label: "Term" },
				{ key: "part1.noEnrolled", label: "Enrolled" },
				{ key: "part1.noCompleted", label: "Completed" },
				{ key: "part1.facultyName", label: "Faculty" },
				{ key: "part1.designation", label: "Designation" },
				{ key: "part1.dateSubmitted", label: "Date Submitted", format: "date" },
			],
		},
		{
			title: "CLOs and PLO Mapping",
			tables: [
				{
					path: "part1.cloPloMapping",
					columns: [
						{ key: "cloCode", label: "CLO" },
						{ key: "cloDescription", label: "CLO Statement" },
						{ key: "ploCode", label: "PLO" },
						{ key: "bloomsLevel", label: "Bloom's Level" },
						{ key: "ipdStage", label: "I-P-D" },
						{ key: "assessmentTypes", label: "Assessment Types" },
						{ key: "weightInGradePct", label: "Weight", suffix: "%" },
					],
					emptyText: "No CLOs mapped",
				},
			],
		},
		{
			title: "Attainment by Assessment Type",
			tables: [
				{
					path: "part2.exams",
					title: "Examinations and Quizzes",
					columns: CAR_ATTAINMENT_COLUMNS,
					emptyText: "No examination data",
				},
				{
					path: "part2.rubric",
					title: "Rubric-Based Outputs",
					columns: CAR_ATTAINMENT_COLUMNS,
					emptyText: "No rubric data",
				},
				{
					path: "part2.perfTasks",
					title: "Performance Tasks",
					columns: CAR_ATTAINMENT_COLUMNS,
					emptyText: "No performance-task data",
				},
				{
					path: "part2.portfolio",
					title: "Portfolio and Capstone",
					columns: CAR_ATTAINMENT_COLUMNS,
					emptyText: "No portfolio data",
				},
			],
		},
		{
			title: "Consolidated CLO Summary by Cohort",
			tables: [
				{
					path: "part3",
					columns: [
						{ key: "yearLevel", label: "Year" },
						{ key: "rows", label: "CLO Attainment" },
						{ key: "cohortAvg", label: "Cohort Average" },
					],
					emptyText: "No cohort summary",
				},
			],
		},
		{
			title: "At-Risk Students",
			fields: [
				{ key: "part4.count", label: "Students At Risk" },
				{
					key: "part4.dateReportedToProgramChair",
					label: "Date Reported to Program Chair",
					format: "date",
				},
			],
			tables: [
				{
					path: "part4.rows",
					columns: [
						{ key: "studentName", label: "Student" },
						{ key: "studentNumber", label: "Student No." },
						{ key: "yearLevel", label: "Year" },
						{ key: "atRiskClos", label: "CLOs At Risk" },
						{ key: "intervention", label: "Intervention" },
					],
					emptyText: "No students at risk",
				},
			],
		},
		{
			title: "Course-Level CQI Entries",
			tables: [
				{
					path: "part5",
					columns: [
						{ key: "cloCode", label: "CLO" },
						{ key: "cloDescription", label: "CLO Statement" },
						{ key: "attainmentPct", label: "Attainment", format: "percent" },
						{ key: "rootCauseCategory", label: "Root Cause" },
						{ key: "intervention", label: "Intervention" },
						{ key: "owner", label: "Owner" },
						{ key: "timelineAndKpi", label: "Timeline and KPI" },
					],
					emptyText: "No CQI entries",
				},
			],
		},
		{
			title: "Indirect Evidence and Teaching Strategies",
			fields: [
				{ key: "part6.teachingStrategies", label: "Teaching Strategies" },
				{ key: "part6.facultyReflection", label: "Faculty Reflection" },
			],
			tables: [
				{
					path: "part6.studentExitCrossReferences",
					title: "Student Perception vs Direct Attainment",
					columns: [
						{ key: "cloPloCode", label: "CLO / PLO" },
						{
							key: "studentAvgPerceived",
							label: "Perceived Average",
						},
						{
							key: "directAttainmentPct",
							label: "Direct Attainment",
							format: "percent",
						},
						{ key: "facultyNote", label: "Faculty Note" },
					],
					emptyText: "No indirect evidence",
				},
			],
		},
		{
			title: "Certification and Program Chair Disposition",
			fields: [
				{
					key: "part7.facultyCertification",
					label: "Faculty Certified",
					format: "yesNo",
				},
				{ key: "part7.submittedBy", label: "Submitted By" },
				{ key: "part7.receivedBy", label: "Received By" },
				{
					key: "part7.programChairDisposition.accepted",
					label: "Accepted",
					format: "yesNo",
				},
				{
					key: "part7.programChairDisposition.returnReason",
					label: "Return Reason",
				},
				{
					key: "part7.programChairDisposition.returnByDate",
					label: "Return By",
					format: "date",
				},
				{
					key: "part7.programChairDisposition.cqiEntriesReviewed",
					label: "CQI Entries Reviewed",
					format: "yesNo",
				},
				{
					key: "part7.programChairDisposition.escalationRequired",
					label: "Escalation Required",
					format: "yesNo",
				},
				{
					key: "part7.programChairDisposition.atRiskListReceived",
					label: "At-Risk List Received",
					format: "yesNo",
				},
			],
		},
	],
};

/** CLO Attainment Summary: Full Term by Year-Level Cohort. */
export const cloAttainmentSummaryLayout: FormLayout = {
	title: "CLO Attainment Summary: Full Term by Year-Level Cohort",
	sections: [
		{
			title: "Course and Term",
			fields: [
				{ key: "course.code", label: "Course Code" },
				{ key: "course.title", label: "Course Title" },
				{ key: "program.code", label: "Program Code" },
				{ key: "program.name", label: "Program" },
				{ key: "term.schoolYear", label: "Academic Year" },
				{ key: "term.semester", label: "Semester" },
				{ key: "sectionCode", label: "Section" },
			],
		},
		{
			title: "CLO Attainment",
			tables: [
				{
					path: "rows",
					columns: [
						{ key: "cloCode", label: "CLO" },
						{ key: "examPct", label: "Exam", format: "percent" },
						{ key: "atPct", label: "Attainment Test", format: "percent" },
						{ key: "tlaPct", label: "Teaching-Learning", format: "percent" },
						{ key: "outputPct", label: "Output", format: "percent" },
						{
							key: "weightedAvgPct",
							label: "Weighted Average",
							format: "percent",
						},
						{ key: "level", label: "Level" },
						{ key: "status", label: "Status" },
					],
					emptyText: "No CLO attainment recorded",
				},
			],
		},
		{
			title: "Level Summary",
			fields: [
				{ key: "summary.averagePct", label: "Average", format: "percent" },
				{ key: "summary.level", label: "Level" },
				{ key: "summary.belowCount", label: "CLOs Below Benchmark" },
				{ key: "summary.totalCount", label: "CLOs Assessed" },
			],
		},
	],
};

/** Portfolio and Assessment Records with CLO Evidence. */
export const portfolioAssessmentRecordLayout: FormLayout = {
	title: "Portfolio and Assessment Records with CLO Evidence",
	sections: [
		{
			title: "Portfolio Event",
			fields: [
				{ key: "header.studentName", label: "Student" },
				{ key: "header.studentId", label: "Student ID" },
				{ key: "header.program", label: "Program" },
				{ key: "header.yearLevelCohort", label: "Year-Level Cohort" },
				{ key: "header.portfolioEvent", label: "Event" },
				{ key: "header.portfolioMilestone", label: "Milestone" },
				{ key: "header.assessmentDate", label: "Date", format: "date" },
				{ key: "header.cloEvidence", label: "CLOs Evidenced" },
				{ key: "header.assessor1", label: "Assessor 1" },
				{ key: "header.assessor2", label: "Assessor 2" },
				{ key: "header.industryAssessor", label: "Industry Assessor" },
				{ key: "header.additionalPanelist", label: "Additional Panelist" },
			],
		},
		{
			title: "Rubric Scoring Record",
			tables: [
				{
					path: "criteriaRows",
					editable: true,
					addable: true,
					removable: true,
					columns: [
						{ key: "cloCode", label: "CLO" },
						{ key: "cloDescription", label: "CLO Statement" },
						{ key: "criterionName", label: "Criterion" },
						{ key: "maxScore", label: "Max Score" },
						{ key: "assessor1Score", label: "Assessor 1" },
						{ key: "assessor2Score", label: "Assessor 2" },
						{ key: "industryScore", label: "Industry" },
						{ key: "consensusScore", label: "Consensus" },
						{ key: "evidenceNotes", label: "Evidence Notes" },
					],
					emptyText: "No criteria scored",
				},
			],
		},
	],
};

/** Capstone / Culminating Panel Evaluation. */
export const capstonePanelLayout: FormLayout = {
	title: "Capstone / Culminating Panel Evaluation",
	sections: [
		{
			title: "Capstone Details",
			fields: [
				{ key: "header.studentName", label: "Student" },
				{ key: "header.studentId", label: "Student ID" },
				{ key: "header.program", label: "Program" },
				{ key: "header.academicYear", label: "Academic Year" },
				{ key: "header.capstoneTitle", label: "Capstone Title" },
				{ key: "header.type", label: "Type" },
				{ key: "header.panelDate", label: "Panel Date", format: "date" },
				{ key: "header.venue", label: "Venue" },
				{ key: "header.sectionCohort", label: "Section / Cohort" },
				{ key: "header.panelMemberCount", label: "Panel Members" },
			],
		},
		{
			title: "Panel Composition",
			fields: [
				{ key: "header.chair", label: "Chair" },
				{ key: "header.member2", label: "Member" },
				{ key: "header.industryAssessor", label: "Industry Assessor" },
				{ key: "header.additionalPanelist", label: "Additional Panelist" },
			],
		},
		{
			title: "PLO-Based Rubric Scoring",
			tables: [
				{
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
						{ key: "ploRatings", label: "PLO Ratings", format: "json" },
						{ key: "overallComments", label: "Comments", multiline: true },
					],
					emptyText: "No panel ratings",
				},
			],
		},
		{
			title: "Program-Readiness Declaration",
			fields: [
				{
					key: "programReadinessDeclaration",
					label: "Declaration",
				},
				{
					key: "cqiActionRequired",
					label: "CQI Action Required",
					format: "yesNo",
				},
			],
		},
	],
};

// ---------------------------------------------------------------------------
// Attainment
// ---------------------------------------------------------------------------

/** PLO Attainment Summary. */
export const ploAttainmentSummaryLayout: FormLayout = {
	title: "PLO Attainment Summary",
	sections: [
		{
			title: "Program and Term",
			fields: [
				{ key: "program.code", label: "Program Code" },
				{ key: "program.name", label: "Program" },
				{ key: "term.schoolYear", label: "Academic Year" },
				{ key: "term.semester", label: "Semester" },
				{ key: "feed.sections", label: "Sections Assessed" },
				{ key: "feed.fed", label: "Sections Reporting" },
			],
		},
		{
			title: "PLO Attainment",
			tables: [
				{
					path: "plos",
					columns: [
						{ key: "ploCode", label: "PLO" },
						{ key: "ploDescription", label: "PLO Statement" },
						{ key: "targetPct", label: "Target", format: "percent" },
						{ key: "attainedPct", label: "Attained", format: "percent" },
						{ key: "achieved", label: "MET", format: "yesNo" },
						{ key: "studentsBelow", label: "Students Below" },
						{ key: "completeness", label: "Completeness", suffix: "%" },
						{ key: "rule3Met", label: "Completeness Rule", format: "yesNo" },
						{ key: "mappedClos", label: "Mapped CLOs" },
					],
					emptyText: "No PLO attainment recorded",
				},
			],
		},
		{
			title: "Summary",
			fields: [
				{
					key: "summary.averagePct",
					label: "Program Average",
					format: "percent",
				},
				{ key: "summary.belowCount", label: "PLOs Below Target" },
			],
		},
	],
};

/** Cohort PLO Tracking. */
export const cohortTrackingLayout: FormLayout = {
	title: "Cohort PLO Tracking",
	sections: [
		{
			title: "Program and Academic Year",
			fields: [
				{ key: "program.code", label: "Program Code" },
				{ key: "program.name", label: "Program" },
			],
		},
		{
			title: "Cohort Attainment by Year Level",
			tables: [
				{
					path: "lines",
					columns: [
						{ key: "yearLevel", label: "Year" },
						{ key: "trend", label: "Trend" },
						{ key: "cqiTriggered", label: "CQI Triggered", format: "yesNo" },
						{ key: "terms", label: "Term Attainment" },
					],
					emptyText: "No cohort tracking recorded",
				},
			],
		},
		{
			title: "Program-Level PLO Attainment",
			tables: [
				{
					path: "plos",
					columns: [
						{ key: "termId", label: "Term" },
						{ key: "ploCode", label: "PLO" },
						{ key: "ploDescription", label: "PLO Statement" },
						{ key: "attainmentPct", label: "Attainment", format: "percent" },
						{ key: "achieved", label: "Achieved", format: "yesNo" },
					],
					emptyText: "No PLO attainment recorded",
				},
			],
		},
		{
			title: "Cohort Annotations",
			tables: [
				{
					path: "annotations",
					columns: [
						{ key: "yearLevel", label: "Year" },
						{ key: "termId", label: "Term" },
						{ key: "cloCode", label: "CLO" },
						{ key: "cqiFlag", label: "CQI Flag", format: "yesNo" },
						{ key: "followUp", label: "Follow-Up" },
					],
					emptyText: "No annotations",
				},
			],
		},
	],
};

// ---------------------------------------------------------------------------
// CQI / ACT
// ---------------------------------------------------------------------------

/** PLO Attainment Report with Gap Analysis Matrix. */
export const ploGapAnalysisLayout: FormLayout = {
	title: "PLO Attainment Report with Gap Analysis Matrix",
	sections: [
		{
			title: "Program and Term",
			fields: [
				{ key: "program.code", label: "Program Code" },
				{ key: "program.name", label: "Program" },
				{ key: "term.schoolYear", label: "Academic Year" },
				{ key: "term.semester", label: "Semester" },
			],
		},
		{
			title: "PLO Status by Cohort",
			tables: [
				{
					path: "plos",
					columns: [
						{ key: "ploCode", label: "PLO" },
						{ key: "ploDescription", label: "PLO Statement" },
						{
							key: "programAvgPct",
							label: "Program Average",
							format: "percent",
						},
						{ key: "status", label: "Status" },
						{ key: "notMetCohorts", label: "Cohorts Not Met" },
						{ key: "cohorts", label: "Cohort Attainment" },
					],
					emptyText: "No PLO status recorded",
				},
			],
		},
		{
			title: "Gap Analysis Matrix",
			tables: [
				{
					path: "gapRows",
					editable: true,
					columns: [
						{ key: "ploCode", label: "PLO", readOnly: true },
						{ key: "cohortYearLevel", label: "Cohort", readOnly: true },
						{
							key: "attainmentPct",
							label: "Attainment",
							format: "percent",
							readOnly: true,
						},
						{ key: "rootCauseCategory", label: "Root Cause" },
						{ key: "rootCauseAnalysis", label: "Analysis", multiline: true },
						{ key: "namedOwner", label: "Owner" },
						{
							key: "cqiActionPlanEntryId",
							label: "CQI Entry",
							readOnly: true,
						},
					],
					emptyText: "No gaps recorded",
				},
			],
		},
		{
			title: "Program Chair Summary",
			fields: [{ key: "programChairSummary", label: "Summary" }],
		},
	],
};

/** CQI Action Plan. */
export const cqiActionPlanLayout: FormLayout = {
	title: "CQI Action Plan",
	sections: [
		{
			title: "Program and Term",
			fields: [
				{ key: "program.code", label: "Program Code" },
				{ key: "program.name", label: "Program" },
				{ key: "term.schoolYear", label: "Academic Year" },
				{ key: "term.semester", label: "Semester" },
			],
		},
		{
			title: "CQI Action Entries",
			tables: [
				{
					path: "entries",
					editable: true,
					columns: [
						{ key: "ploCode", label: "PLO", readOnly: true },
						{ key: "evidenceSource", label: "CAR Evidence", readOnly: true },
						{
							key: "priorAttainmentPct",
							label: "Attainment",
							format: "percent",
							readOnly: true,
						},
						{ key: "rootCauseCategory", label: "Root Cause" },
						{ key: "intervention", label: "Intervention", multiline: true },
						{ key: "owner", label: "Owner" },
						{ key: "ownerRole", label: "Owner Role", readOnly: true },
						{
							key: "timelineAndKpi",
							label: "Timeline and KPI",
							multiline: true,
						},
						{ key: "status", label: "Status", readOnly: true },
						{ key: "interventionImplemented", label: "Implemented" },
						{
							key: "currentAttainmentPct",
							label: "Current",
							format: "percent",
						},
					],
					emptyText: "No CQI entries",
				},
			],
		},
	],
};

/** Annual Program Assessment Report (APAR). */
export const annualProgramReportLayout: FormLayout = {
	title: "Annual Program Assessment Report (APAR)",
	sections: [
		{
			title: "Program and Academic Year",
			fields: [
				{ key: "program.code", label: "Program Code" },
				{ key: "program.name", label: "Program" },
				{ key: "term.schoolYear", label: "Academic Year" },
				{ key: "term.semester", label: "Semester" },
				{ key: "dueDate", label: "Due Date", format: "date" },
			],
		},
		{
			title: "Assessment Indicators",
			tables: [
				{
					path: "kpis",
					columns: [
						{ key: "kpiCode", label: "Code" },
						{ key: "kpiLabel", label: "Indicator" },
						{ key: "description", label: "Description" },
						{ key: "value", label: "Value" },
						{ key: "target", label: "Target" },
						{ key: "status", label: "Status" },
					],
					emptyText: "No indicators recorded",
				},
			],
		},
		{
			title: "Attachments",
			tables: [
				{
					path: "attachments",
					editable: true,
					columns: CHECKLIST_RECORD_COLUMNS,
				},
			],
		},
		{
			title: "Narratives",
			tables: [
				{
					path: "narratives",
					editable: true,
					columns: NARRATIVE_RECORD_COLUMNS,
				},
			],
		},
	],
};

/** Closing-the-Loop (CTL) Report. */
export const closingTheLoopLayout: FormLayout = {
	title: "Closing-the-Loop (CTL) Report",
	sections: [
		{
			title: "Program and Academic Year",
			fields: [
				{ key: "program.code", label: "Program Code" },
				{ key: "program.name", label: "Program" },
				{ key: "term.schoolYear", label: "Academic Year" },
				{ key: "term.semester", label: "Semester" },
			],
		},
		{
			title: "Loop Closure per CQI Entry",
			tables: [
				{
					path: "rows",
					editable: true,
					columns: [
						{ key: "ploCode", label: "PLO", readOnly: true },
						{
							key: "interventionDescription",
							label: "CQI Intervention",
							readOnly: true,
							multiline: true,
						},
						{
							key: "gapFindingAndEvidence",
							label: "Gap Finding",
							multiline: true,
						},
						{
							key: "interventionImplementedText",
							label: "Intervention Implemented",
							multiline: true,
						},
						{
							key: "priorAttainmentPct",
							label: "Prior",
							format: "percent",
						},
						{
							key: "currentAttainmentPct",
							label: "Current",
							format: "percent",
						},
						{
							key: "conditions12Met",
							label: "Conditions 1-2",
							format: "yesNo",
						},
						{ key: "condition3Met", label: "Condition 3", format: "yesNo" },
						{ key: "condition4Met", label: "Condition 4", format: "yesNo" },
						{ key: "condition5Met", label: "Condition 5", format: "yesNo" },
						{ key: "loopStatus", label: "Loop Status", readOnly: true },
					],
					emptyText: "No loop closure recorded",
				},
			],
		},
		{
			title: "Identify Step",
			fields: [
				{
					key: "identify.c1PriorCycleKpisAchieved",
					label: "All Prior KPIs Achieved",
					multiline: true,
				},
				{
					key: "identify.c2PreviouslyMetDeclining",
					label: "Previously MET PLOs Declining",
					multiline: true,
				},
				{
					key: "identify.c3ExternalShifts",
					label: "External Shifts",
					multiline: true,
				},
				{
					key: "identify.c4ProactiveImprovements",
					label: "Proactive Improvements",
					multiline: true,
				},
			],
		},
	],
};

// ---------------------------------------------------------------------------
// Escalation
// ---------------------------------------------------------------------------

/** Systemic Gap Report. */
export const systemicGapReportLayout: FormLayout = {
	title: "Systemic Gap Report",
	sections: [
		{
			title: "Identification",
			fields: [
				{ key: "header.program", label: "Program" },
				{ key: "header.dean", label: "Dean" },
				{ key: "header.programChair", label: "Program Chair" },
				{ key: "header.ploCodesWithGap", label: "PLOs With Gap" },
				{ key: "header.yearLevelCohorts", label: "Cohorts" },
				{
					key: "header.cycleCountBelowBenchmark",
					label: "Cycles Below Benchmark",
				},
				{ key: "header.ayFirstFailure", label: "First Failure AY" },
				{ key: "header.aySecondFailure", label: "Second Failure AY" },
				{ key: "header.ayThirdFailure", label: "Third Failure AY" },
				{
					key: "header.dateTriggerIdentified",
					label: "Trigger Identified",
					format: "date",
				},
				{ key: "header.dueDate", label: "Due Date", format: "date" },
			],
		},
		{
			title: "Three-Cycle Evidence",
			tables: [
				{
					path: "cycleRows",
					editable: true,
					addable: true,
					removable: true,
					columns: [
						{ key: "ayCycle", label: "Cycle" },
						{ key: "cohort", label: "Cohort" },
						{
							key: "ploAttainmentPct",
							label: "Attainment",
							format: "percent",
						},
						{ key: "benchmarkPct", label: "Benchmark", format: "percent" },
						{ key: "status", label: "Status" },
						{
							key: "interventionsImplemented",
							label: "Interventions Implemented",
						},
					],
					emptyText: "No cycle evidence recorded",
				},
			],
			fields: [
				{
					key: "evidenceNarrative",
					label: "Evidence Narrative",
					multiline: true,
				},
			],
		},
		{
			title: "Root Cause and Structural Response",
			fields: [
				{ key: "rootCauseCategory", label: "Root Cause Category" },
				{
					key: "rootCauseAnalysis",
					label: "Root Cause Analysis",
					multiline: true,
				},
				{
					key: "recommendedStructuralResponse",
					label: "Structural Response",
					multiline: true,
				},
				{ key: "capaPlanOutline", label: "CAPA Plan Outline", multiline: true },
			],
		},
		{
			title: "Review and Decision",
			fields: [
				{ key: "signatures.dean", label: "Dean" },
				{ key: "signatures.pacChair", label: "PAC Chair" },
				{ key: "signatures.vpaa", label: "VPAA" },
			],
		},
	],
};

/** Corrective and Preventive Action (CAPA) Plan. */
export const capaPlanLayout: FormLayout = {
	title: "Corrective and Preventive Action (CAPA) Plan",
	sections: [
		{
			title: "CAPA Identification",
			fields: [
				{ key: "header.program", label: "Program" },
				{ key: "header.ploCodes", label: "PLOs" },
				{ key: "header.cohortCodes", label: "Cohorts" },
				{ key: "header.systemicGapReportId", label: "Systemic Gap Report" },
				{ key: "header.startDate", label: "Start Date", format: "date" },
				{ key: "header.seniorLeaderOwner", label: "Senior Leader Owner" },
				{ key: "header.dean", label: "Dean" },
				{
					key: "header.expectedResolutionAy",
					label: "Expected Resolution AY",
				},
				{
					key: "header.aqauMonitoringFrequency",
					label: "AQAU Monitoring",
				},
			],
		},
		{
			title: "Actions and Milestones",
			tables: [
				{
					path: "actions",
					editable: true,
					addable: true,
					removable: true,
					maxRows: 8,
					addLabel: "Add action",
					columns: [
						{ key: "actionId", label: "No.", readOnly: true },
						{ key: "description", label: "Action", multiline: true },
						{ key: "interventionType", label: "Intervention Type" },
						{ key: "owner", label: "Owner" },
						{
							key: "targetCompletionDate",
							label: "Target Date",
							format: "date",
						},
						{ key: "progressPct", label: "Progress", suffix: "%" },
						{ key: "evidenceUrl", label: "Evidence" },
					],
					emptyText: "No actions recorded",
				},
			],
		},
		{
			title: "Progress Monitoring",
			tables: [
				{
					path: "progressReviews",
					editable: true,
					addable: true,
					removable: true,
					columns: [
						{ key: "reviewDate", label: "Review Date", format: "date" },
						{
							key: "ploAttainmentAtReview",
							label: "PLO Attainment",
							format: "percent",
						},
						{ key: "status", label: "Status" },
						{
							key: "actionsCompletedPct",
							label: "Actions Completed",
							suffix: "%",
						},
						{ key: "aqauNotes", label: "AQAU Notes" },
					],
					emptyText: "No progress reviews",
				},
			],
		},
		{
			title: "Closure Declaration",
			fields: [
				{ key: "closureDeclaration", label: "Declaration" },
				{
					key: "benchmarkSustainedCycles",
					label: "Benchmark Sustained Cycles",
				},
			],
		},
	],
};

/** Institutional Management Review Records. */
export const institutionalReviewLayout: FormLayout = {
	title: "Institutional Management Review Records",
	sections: [
		{
			title: "Meeting Details",
			fields: [
				{ key: "header.meetingDate", label: "Meeting Date", format: "date" },
				{ key: "header.venueMode", label: "Venue / Mode" },
				{ key: "header.presidedBy", label: "Presided By" },
				{ key: "header.qaDirector", label: "QA Director" },
				{ key: "header.deansPresent", label: "Deans Present" },
				{ key: "header.deansAbsent", label: "Deans Absent" },
			],
		},
		{
			title: "Program Review Summary",
			tables: [
				{
					path: "programReviews",
					editable: true,
					addable: true,
					removable: true,
					columns: [
						{ key: "programCode", label: "Program" },
						{ key: "programName", label: "Program Name" },
						{
							key: "overallPloAttainmentPct",
							label: "PLO Attainment",
							format: "percent",
						},
						{ key: "aparComplete", label: "APAR Complete", format: "yesNo" },
						{ key: "ctlSubmitted", label: "CTL Submitted", format: "yesNo" },
						{
							key: "systemicGapReported",
							label: "Systemic Gap",
							format: "yesNo",
						},
						{ key: "priorityNotes", label: "Notes" },
					],
					emptyText: "No program reviews recorded",
				},
			],
		},
		{
			title: "CQI Action Completion",
			tables: [
				{
					path: "cqiCompletions",
					editable: true,
					addable: true,
					removable: true,
					columns: [
						{ key: "programCode", label: "Program" },
						{ key: "programName", label: "Program Name" },
						{ key: "totalPlanned", label: "Planned" },
						{ key: "completed", label: "Completed" },
						{
							key: "completionRatePct",
							label: "Completion Rate",
							suffix: "%",
						},
						{ key: "notes", label: "Notes" },
					],
					emptyText: "No completion data",
				},
			],
		},
		{
			title: "Decisions and Priorities",
			fields: [
				{
					key: "decisions.institutionalPriorities",
					label: "Institutional Priorities",
				},
				{ key: "decisions.capaStatusUpdates", label: "CAPA Status Updates" },
				{
					key: "decisions.resourceAllocations",
					label: "Resource Allocations",
				},
				{ key: "decisions.policyUpdates", label: "Policy Updates" },
				{
					key: "decisions.nonCompliantPrograms",
					label: "Non-Compliant Programs",
				},
			],
		},
		{
			title: "Approval",
			fields: [
				{ key: "signatures.qaDirector", label: "QA Director" },
				{ key: "signatures.president", label: "School President" },
			],
		},
	],
};

// ---------------------------------------------------------------------------
// Surveys
// ---------------------------------------------------------------------------

/** Student Exit Survey: PLO Attainment Summary by Year Level. */
export const studentExitSurveyLayout: FormLayout = {
	title: "Student Exit Survey: PLO Attainment Summary by Year Level",
	sections: [
		{
			title: "Survey Administration",
			fields: [
				{ key: "header.program", label: "Program" },
				{
					key: "header.semesterAcademicYear",
					label: "Semester / Academic Year",
				},
				{
					key: "header.dateAdministered",
					label: "Date Administered",
					format: "date",
				},
				{ key: "header.surveyMode", label: "Survey Mode" },
				{ key: "header.totalEnrolled", label: "Enrolled" },
				{ key: "header.totalRespondents", label: "Respondents" },
				{ key: "header.responseRatePct", label: "Response Rate", suffix: "%" },
				{ key: "header.year1Respondents", label: "Year 1 Respondents" },
				{ key: "header.year2Respondents", label: "Year 2 Respondents" },
				{ key: "header.year3Respondents", label: "Year 3 Respondents" },
				{ key: "header.year4Respondents", label: "Year 4 Respondents" },
			],
		},
		{
			title: "PLO Attainment by Year Level",
			tables: [
				{
					path: "ploRows",
					editable: true,
					addable: true,
					removable: true,
					addLabel: "Add PLO row",
					columns: [
						{ key: "ploCode", label: "PLO" },
						{ key: "description", label: "PLO Statement" },
						{ key: "y1AvgRating", label: "Year 1" },
						{ key: "y2AvgRating", label: "Year 2" },
						{ key: "y3AvgRating", label: "Year 3" },
						{ key: "y4AvgRating", label: "Year 4" },
					],
					emptyText: "No PLO ratings recorded",
				},
			],
		},
		{
			title: "Divergence and Themes",
			fields: [
				{
					key: "divergenceInvestigationNotes",
					label: "Divergence Investigation",
				},
				{ key: "qualitativeThemes", label: "Qualitative Themes" },
			],
		},
	],
};
