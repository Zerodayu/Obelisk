import type { Column, FormLayout } from "../types";

// NOTE: Source labels use the cross-reference's ↪ annotations, never provisional titles.
const PROGRAM_SOURCE = "↪ F01";
const COURSE_SOURCE = "↪ F23";
const RAW_CLO_SOURCE = "↪ F08";
const CURRICULUM_SOURCE = "↪ F03";
const PORTFOLIO_SOURCE = "↪ F11";
const CLO_SURVEY_SOURCE = "↪ F15";
const PERCEPTION_SOURCE = "↪ F16";
const EXIT_QUESTIONNAIRE_SOURCE = "↪ F19";
const OJT_SOURCE = "↪ F10";
const CQI_SOURCE = "↪ F28";

const AGREEMENT_SCALE_ROWS = [
	{ rating: "5", label: "Strongly Agree" },
	{ rating: "4", label: "Agree" },
	{ rating: "3", label: "Neutral" },
	{ rating: "2", label: "Disagree" },
	{ rating: "1", label: "Strongly Disagree" },
];

const EXIT_INTERPRETATION_ROWS = [
	{
		mean: "4.21–5.00",
		interpretation: "Strongly Agree",
		perceivedAttainment: "Very High",
	},
	{
		mean: "3.41–4.20",
		interpretation: "Agree",
		perceivedAttainment: "High",
	},
	{
		mean: "2.61–3.40",
		interpretation: "Neutral",
		perceivedAttainment: "Moderate",
	},
	{
		mean: "1.81–2.60",
		interpretation: "Disagree",
		perceivedAttainment: "Low",
	},
	{
		mean: "1.00–1.80",
		interpretation: "Strongly Disagree",
		perceivedAttainment: "Very Low",
	},
];

const EXIT_TALLY_COLUMNS: Column[] = [
	{
		key: "ploCode",
		label: "PLO",
		readOnly: true,
		source: PROGRAM_SOURCE,
	},
	{
		key: "rating5Count",
		label: "5",
		readOnly: true,
		source: EXIT_QUESTIONNAIRE_SOURCE,
	},
	{
		key: "rating4Count",
		label: "4",
		readOnly: true,
		source: EXIT_QUESTIONNAIRE_SOURCE,
	},
	{
		key: "rating3Count",
		label: "3",
		readOnly: true,
		source: EXIT_QUESTIONNAIRE_SOURCE,
	},
	{
		key: "rating2Count",
		label: "2",
		readOnly: true,
		source: EXIT_QUESTIONNAIRE_SOURCE,
	},
	{
		key: "rating1Count",
		label: "1",
		readOnly: true,
		source: EXIT_QUESTIONNAIRE_SOURCE,
	},
	{
		key: "totalResponses",
		label: "Valid Ratings (N)",
		tooltip: "Total responses across 1–5",
		readOnly: true,
	},
	{
		key: "percentAgree",
		label: "% Agree + Strongly Agree",
		tooltip: "(Count of 4 + 5) ÷ N × 100",
		format: "percent",
		readOnly: true,
	},
	{
		key: "meanRating",
		label: "Weighted Mean",
		tooltip: "Σ(Rating × Count) ÷ N (1.00–5.00)",
		readOnly: true,
	},
];

const EXIT_TALLY_FILED_COLUMNS: Column[] = [
	{ key: "ploCode", label: "PLO" },
	{ key: "rating5Count", label: "5" },
	{ key: "rating4Count", label: "4" },
	{ key: "rating3Count", label: "3" },
	{ key: "rating2Count", label: "2" },
	{ key: "rating1Count", label: "1" },
	{ key: "totalResponses", label: "N" },
	{ key: "percentAgree", label: "% A+SA", format: "percent" },
	{ key: "meanRating", label: "Mean" },
];

/** CLO Achievement Survey (Student Self-Assessment). */
export const cloAchievementSurveyLayout: FormLayout = {
	title: "CLO Achievement Survey (Student Self-Assessment)",
	metadata: [
		{ label: "Phase", value: "CHECK" },
		{ label: "Evidence", value: "Indirect" },
		{ label: "Deadline", value: "End of term, before grades are released" },
		{ label: "Retention", value: "5 years" },
	],
	approval: "None. No signature block.",
	purpose:
		"Collect a confidential student self-assessment of course learning outcome achievement; responses do not affect grades.",
	sections: [
		{
			title: "Section A: Message and Instructions to Students",
			blocks: [
				{
					type: "note",
					text: "Rate each CLO on a 5-point scale; explain ratings of 1–2. Confidential; does not affect grades.",
				},
			],
		},
		{
			title: "Section B: Course and Respondent Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.courseCode",
							label: "Course Code",
							readOnly: true,
							source: COURSE_SOURCE,
						},
						{
							key: "header.courseTitle",
							label: "Course Title",
							readOnly: true,
							source: COURSE_SOURCE,
						},
						{
							key: "header.program",
							label: "Program",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{ key: "header.semester", label: "Semester" },
						{
							key: "header.academicYear",
							label: "Academic Year",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{
							key: "header.yearLevelCohort",
							label: "Year",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "header.section",
							label: "Section",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "header.facultyName",
							label: "Faculty-in-Charge",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{ key: "header.studentName", label: "Student Name (optional)" },
						{ key: "header.studentId", label: "Student ID (optional)" },
						{ key: "header.date", label: "Date", format: "date" },
					],
				},
			],
		},
		{
			title: "Section C: Scale",
			blocks: [
				{
					type: "table",
					table: {
						columns: [
							{ key: "rating", label: "Rating" },
							{ key: "label", label: "Meaning" },
						],
						staticRows: AGREEMENT_SCALE_ROWS,
					},
				},
			],
		},
		{
			title: "Section D: CLO Self-Assessment",
			blocks: [
				{
					type: "table",
					table: {
						path: "cloRows",
						editable: true,
						columns: [
							{
								key: "cloCode",
								label: "CLO",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "statement",
								label: "I feel I have achieved [CLO statement] in this course.",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "rating",
								label: "Rating",
								options: ["5", "4", "3", "2", "1"],
							},
						],
						filedColumns: [
							{ key: "cloCode", label: "CLO" },
							{
								key: "statement",
								label:
									'"I feel I have achieved [CLO statement] in this course."',
							},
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
						],
						emptyText: "No CLO self-assessment filed",
					},
				},
			],
		},
		{
			title: "Section E: Comments / Feedback",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "comments.workedWell",
							label: "1. What worked well?",
							multiline: true,
						},
						{
							key: "comments.improvements",
							label: "2. What could be improved?",
							multiline: true,
						},
						{
							key: "comments.lowRatingReasons",
							label: "3. Reasons for low ratings (CLO no.)",
							multiline: true,
						},
						{
							key: "comments.other",
							label: "4. Other comments",
							multiline: true,
						},
					],
				},
			],
		},
	],
};

/** CLO Achievement Perception Survey: Tabulation per Course. */
export const cloPerceptionSurveyLayout: FormLayout = {
	title: "CLO Achievement Perception Survey: Tabulation per Course",
	metadata: [
		{ label: "Phase", value: "DO / CHECK" },
		{ label: "Evidence", value: "Indirect" },
		{ label: "Deadline", value: "End of term, before grades" },
		{ label: "Retention", value: "5 years" },
	],
	approval: "Program Chair receipt.",
	purpose:
		"Tabulate CLO achievement survey responses per course, compare perception with direct attainment, and document faculty review.",
	sections: [
		{
			title: "1. Course and Survey Details",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.courseCode",
							label: "Course Code",
							readOnly: true,
							source: COURSE_SOURCE,
						},
						{
							key: "header.courseTitle",
							label: "Course Title",
							readOnly: true,
							source: COURSE_SOURCE,
						},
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
						{
							key: "header.section",
							label: "Section(s)",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "header.yearLevelCohort",
							label: "Year",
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
							key: "header.totalEnrolled",
							label: "Total Enrolled",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "header.totalRespondents",
							label: "Respondents",
							source: CLO_SURVEY_SOURCE,
						},
						{
							key: "header.responseRatePct",
							label: "Response Rate (target ≥60%)",
							format: "percent",
							readOnly: true,
						},
						{ key: "header.semester", label: "Semester" },
						{
							key: "header.dateAdministered",
							label: "Date Administered",
							format: "date",
						},
					],
				},
			],
		},
		{
			title: "2. Perception Tabulation",
			blocks: [
				{
					type: "table",
					table: {
						path: "cloRows",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add CLO Row",
						columns: [
							{
								key: "cloCode",
								label: "CLO",
								source: COURSE_SOURCE,
							},
							{
								key: "statement",
								label: "CLO Statement",
								source: COURSE_SOURCE,
							},
							{
								key: "rating5Count",
								label: "Strongly Agree (5)",
								tooltip: "Number of students rating 5 (Strongly Agree)",
								source: CLO_SURVEY_SOURCE,
							},
							{
								key: "rating4Count",
								label: "Agree (4)",
								tooltip: "Number of students rating 4 (Agree)",
								source: CLO_SURVEY_SOURCE,
							},
							{
								key: "rating3Count",
								label: "Neutral (3)",
								tooltip: "Number of students rating 3 (Neutral)",
								source: CLO_SURVEY_SOURCE,
							},
							{
								key: "rating2Count",
								label: "Disagree (2)",
								tooltip: "Number of students rating 2 (Disagree)",
								source: CLO_SURVEY_SOURCE,
							},
							{
								key: "rating1Count",
								label: "Strongly Disagree (1)",
								tooltip: "Number of students rating 1 (Strongly Disagree)",
								source: CLO_SURVEY_SOURCE,
							},
							{
								key: "totalResponses",
								label: "Valid Ratings (N)",
								tooltip: "Auto-computed sum of ratings 1–5",
								readOnly: true,
							},
							{
								key: "meanRating",
								label: "Weighted Mean",
								tooltip: "Auto-computed Σ(rating × count) ÷ N",
								readOnly: true,
							},
							{
								key: "percentAgree",
								label: "% Agree (4–5)",
								tooltip: "Auto-computed (4 + 5) ÷ N × 100",
								format: "percent",
								readOnly: true,
							},
							{
								key: "targetMet",
								label: "Target ≥80%",
								format: "yesNo",
								readOnly: true,
							},
							{
								key: "directAttainmentPct",
								label: "Direct Attainment (CAR)",
								format: "percent",
								readOnly: true,
								source: COURSE_SOURCE,
							},
						],
						filedColumns: [
							{ key: "cloCode", label: "CLO" },
							{ key: "statement", label: "Statement" },
							{ key: "rating5Count", label: "SA (5)" },
							{ key: "rating4Count", label: "A (4)" },
							{ key: "rating3Count", label: "N (3)" },
							{ key: "rating2Count", label: "D (2)" },
							{ key: "rating1Count", label: "SD (1)" },
							{ key: "totalResponses", label: "N" },
							{ key: "meanRating", label: "Mean" },
							{ key: "percentAgree", label: "% 4+5", format: "percent" },
							{ key: "targetMet", label: "Target ≥80%" },
							{
								key: "directAttainmentPct",
								label: "Direct Att % (CAR)",
								format: "percent",
							},
						],
						emptyText: "No responses tallied",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "courseAverage.meanRating",
							label: "Course Average Mean",
							readOnly: true,
						},
						{
							key: "courseAverage.percentAgree",
							label: "Course Average % 4+5",
							format: "percent",
							readOnly: true,
						},
						{
							key: "courseAverage.targetMet",
							label: "Course Average Target ≥80%",
							format: "yesNo",
							readOnly: true,
						},
						{
							key: "courseAverage.directAttainmentPct",
							label: "Course Average Direct Attainment",
							format: "percent",
							readOnly: true,
							source: COURSE_SOURCE,
						},
					],
				},
			],
		},
		{
			title: "3. Divergence Detection",
			description:
				"Difference = |Survey % 4+5 − Direct Attainment|. A difference of 20 percentage points or more is divergent and requires faculty action.",
			blocks: [
				{
					type: "table",
					table: {
						path: "divergenceRows",
						editable: true,
						columns: [
							{
								key: "cloCode",
								label: "CLO",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "surveyPercentAgree",
								label: "% 4+5 (Survey)",
								format: "percent",
								readOnly: true,
							},
							{
								key: "directAttainmentPct",
								label: "Direct Attainment",
								format: "percent",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "differencePts",
								label: "Difference (pts)",
								readOnly: true,
							},
							{
								key: "status",
								label: "Status",
								options: ["OK", "DIVERGENT"],
								readOnly: true,
							},
							{
								key: "facultyAction",
								label: "Faculty Action Required",
								multiline: true,
							},
						],
						filedColumns: [
							{ key: "cloCode", label: "CLO" },
							{
								key: "surveyPercentAgree",
								label: "% 4+5 (Survey)",
								format: "percent",
							},
							{
								key: "directAttainmentPct",
								label: "Direct Att %",
								format: "percent",
							},
							{ key: "differencePts", label: "Difference (pts)" },
							{ key: "status", label: "Status" },
							{ key: "facultyAction", label: "Faculty Action Required" },
						],
						emptyText: "No divergence analysis filed",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "divergenceNotes",
							label: "Divergence Notes",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "4. Summary of Student Comments",
			blocks: [
				{
					type: "table",
					table: {
						path: "commentRows",
						editable: true,
						staticRows: [
							{ feedbackArea: "What worked well (1–3)" },
							{ feedbackArea: "What could be improved (1–3)" },
							{ feedbackArea: "Reasons for low ratings (1–3)" },
							{ feedbackArea: "Other (1–3)" },
						],
						columns: [
							{ key: "feedbackArea", label: "Feedback Area", readOnly: true },
							{
								key: "themes",
								label: "Themes / Representative Comments",
								multiline: true,
							},
							{ key: "mentions", label: "Mentions" },
						],
						emptyText: "No comment summary filed",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "programOfficeNotes",
							label: "Program Office Notes",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "5. Validation",
			signatures: [
				{
					role: "Tabulated by (Program Office)",
					nameKey: "signatures.tabulatedBy.name",
					designationKey: "signatures.tabulatedBy.designation",
					dateKey: "signatures.tabulatedBy.date",
				},
				{
					role: "Acknowledged by (Faculty-in-Charge)",
					nameKey: "signatures.facultyInCharge.name",
					designationKey: "signatures.facultyInCharge.designation",
					dateKey: "signatures.facultyInCharge.date",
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

/** Multi-Section CLO Consolidation per Course (Direct + Perception). */
export const multiSectionCloConsolidationLayout: FormLayout = {
	title: "Multi-Section CLO Consolidation per Course (Direct + Perception)",
	metadata: [
		{ label: "Phase", value: "CHECK → ACT" },
		{ label: "Evidence", value: "Direct (F23) + Indirect (F16)" },
		{
			label: "Deadline",
			value: "End of term, after all section CARs and F16s",
		},
		{ label: "Retention", value: "5 years" },
	],
	approval: 'Dean ("Noted by").',
	purpose:
		"Consolidate direct attainment and optional perception results across all sections of one course, identify variance and divergence, and assign follow-up action.",
	sections: [
		{
			title: "1. Course Details",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.courseCode",
							label: "Course Code",
							readOnly: true,
							source: COURSE_SOURCE,
						},
						{
							key: "header.courseTitle",
							label: "Course Title",
							readOnly: true,
							source: COURSE_SOURCE,
						},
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
						{ key: "header.courseCoordinator", label: "Course Coordinator" },
						{
							key: "header.dateConsolidated",
							label: "Date Consolidated",
							format: "date",
						},
						{
							key: "header.sectionCount",
							label: "No. of Sections",
							readOnly: true,
						},
					],
				},
			],
		},
		{
			title: "2. Section Roster and Response Rates",
			blocks: [
				{
					type: "table",
					table: {
						path: "sectionRows",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add section",
						columns: [
							{
								key: "section",
								label: "Section",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "facultyName",
								label: "Faculty-in-Charge",
								readOnly: true,
								source: PERCEPTION_SOURCE,
							},
							{
								key: "enrolled",
								label: "Enrolled",
								readOnly: true,
								source: PERCEPTION_SOURCE,
							},
							{
								key: "respondents",
								label: "Respondents",
								readOnly: true,
								source: PERCEPTION_SOURCE,
							},
							{
								key: "responseRatePct",
								label: "Response Rate (%)",
								format: "percent",
								readOnly: true,
								source: PERCEPTION_SOURCE,
							},
							{
								key: "perceptionFiled",
								label: "Perception Tabulation Filed",
								format: "yesNo",
							},
						],
						filedColumns: [
							{ key: "section", label: "Section" },
							{ key: "facultyName", label: "Faculty-in-Charge" },
							{ key: "enrolled", label: "Enrolled" },
							{ key: "respondents", label: "Respondents" },
							{
								key: "responseRatePct",
								label: "Response Rate (%)",
								format: "percent",
							},
							{ key: "perceptionFiled", label: "F16 Filed" },
						],
						emptyText: "No sections recorded",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "summary.totalEnrolled",
							label: "All Sections — Enrolled",
							readOnly: true,
						},
						{
							key: "summary.totalRespondents",
							label: "All Sections — Respondents",
							readOnly: true,
						},
						{
							key: "summary.responseRatePct",
							label: "All Sections — Pooled Response Rate (target ≥60%)",
							format: "percent",
							readOnly: true,
						},
						{
							key: "summary.responseRateMet",
							label: "All Sections — Response Rate Status",
							readOnly: true,
						},
					],
				},
			],
		},
		{
			title: "Part A: Direct Attainment (Formulas 3A, 3B)",
			description:
				"Weighted attainment = Σ(section attainment × section n) ÷ Σn. Standard deviation >10 percentage points is high variance. MET requires ≥70%.",
			blocks: [
				{
					type: "table",
					table: {
						path: "directRows",
						columns: [
							{
								key: "cloCode",
								label: "CLO",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "section1AttainmentPct",
								label: "Sec A Att (%)",
								format: "percent",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "section1StudentCount",
								label: "Sec A n",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "section2AttainmentPct",
								label: "Sec B Att (%)",
								format: "percent",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "section2StudentCount",
								label: "Sec B n",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "section3AttainmentPct",
								label: "Sec C Att (%)",
								format: "percent",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "section3StudentCount",
								label: "Sec C n",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "section4AttainmentPct",
								label: "Sec D Att (%)",
								format: "percent",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "section4StudentCount",
								label: "Sec D n",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "section5AttainmentPct",
								label: "Sec E Att (%)",
								format: "percent",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "section5StudentCount",
								label: "Sec E n",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "section6AttainmentPct",
								label: "Sec F Att (%)",
								format: "percent",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "section6StudentCount",
								label: "Sec F n",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{
								key: "weightedAttainmentPct",
								label: "Weighted Attainment (%)",
								format: "percent",
								readOnly: true,
							},
							{
								key: "standardDeviationPts",
								label: "SD (pp)",
								readOnly: true,
							},
							{ key: "status", label: "Status ≥70%", readOnly: true },
							{
								key: "variance",
								label: "Variance",
								options: ["OK", "HIGH"],
								readOnly: true,
							},
						],
						filedColumns: [
							{ key: "cloCode", label: "CLO" },
							{
								key: "section1",
								label: "Sec A (n=)",
								joinKeys: ["section1AttainmentPct", "section1StudentCount"],
								joinWith: " (n=",
								suffix: ")",
							},
							{
								key: "section2",
								label: "Sec B (n=)",
								joinKeys: ["section2AttainmentPct", "section2StudentCount"],
								joinWith: " (n=",
								suffix: ")",
							},
							{
								key: "section3",
								label: "Sec C (n=)",
								joinKeys: ["section3AttainmentPct", "section3StudentCount"],
								joinWith: " (n=",
								suffix: ")",
							},
							{
								key: "section4",
								label: "Sec D (n=)",
								joinKeys: ["section4AttainmentPct", "section4StudentCount"],
								joinWith: " (n=",
								suffix: ")",
							},
							{
								key: "section5",
								label: "Sec E (n=)",
								joinKeys: ["section5AttainmentPct", "section5StudentCount"],
								joinWith: " (n=",
								suffix: ")",
							},
							{
								key: "section6",
								label: "Sec F (n=)",
								joinKeys: ["section6AttainmentPct", "section6StudentCount"],
								joinWith: " (n=",
								suffix: ")",
							},
							{
								key: "weightedAttainmentPct",
								label: "Weighted Att (%)",
								format: "percent",
							},
							{ key: "standardDeviationPts", label: "SD (pp)" },
							{ key: "status", label: "Status" },
							{ key: "variance", label: "Variance" },
						],
						emptyText: "No direct attainment consolidated",
					},
				},
			],
		},
		{
			title: "Part B (optional)",
			headingLevel: 3,
			description:
				"Pooled perception is included only when perception tabulations are available for the consolidated sections.",
			blocks: [
				{ type: "note", text: "B1. Pooled Perception and Divergence" },
				{
					type: "table",
					table: {
						path: "pooledPerceptionRows",
						columns: [
							{
								key: "cloCode",
								label: "CLO",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "rating5Count",
								label: "ΣSA",
								readOnly: true,
								source: PERCEPTION_SOURCE,
							},
							{
								key: "rating4Count",
								label: "ΣA",
								readOnly: true,
								source: PERCEPTION_SOURCE,
							},
							{
								key: "rating3Count",
								label: "ΣN",
								readOnly: true,
								source: PERCEPTION_SOURCE,
							},
							{
								key: "rating2Count",
								label: "ΣD",
								readOnly: true,
								source: PERCEPTION_SOURCE,
							},
							{
								key: "rating1Count",
								label: "ΣSD",
								readOnly: true,
								source: PERCEPTION_SOURCE,
							},
							{ key: "totalResponses", label: "ΣN total", readOnly: true },
							{ key: "meanRating", label: "Pooled Mean", readOnly: true },
							{
								key: "percentAgree",
								label: "Pooled % 4+5",
								format: "percent",
								readOnly: true,
							},
							{
								key: "targetMet",
								label: "Target ≥80%",
								format: "yesNo",
								readOnly: true,
							},
							{
								key: "directAttainmentPct",
								label: "Direct Attainment (%)",
								format: "percent",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "differencePts",
								label: "Difference (pts)",
								readOnly: true,
							},
							{
								key: "divergent",
								label: "Divergence ≥20",
								format: "yesNo",
								readOnly: true,
							},
						],
						filedColumns: [
							{ key: "cloCode", label: "CLO" },
							{ key: "rating5Count", label: "ΣSA" },
							{ key: "rating4Count", label: "ΣA" },
							{ key: "rating3Count", label: "ΣN" },
							{ key: "rating2Count", label: "ΣD" },
							{ key: "rating1Count", label: "ΣSD" },
							{ key: "totalResponses", label: "ΣN total" },
							{ key: "meanRating", label: "Pooled Mean" },
							{ key: "percentAgree", label: "Pooled % 4+5", format: "percent" },
							{ key: "targetMet", label: "Target ≥80%" },
							{
								key: "directAttainmentPct",
								label: "Direct Att %",
								format: "percent",
							},
							{ key: "differencePts", label: "Difference" },
							{ key: "divergent", label: "Divergence ≥20" },
						],
						emptyText: "No pooled perception filed",
					},
				},
				{ type: "note", text: "B2. Section Comparison (% 4+5)" },
				{
					type: "table",
					table: {
						path: "sectionComparisonRows",
						columns: [
							{ key: "cloCode", label: "CLO", readOnly: true },
							{
								key: "section1PercentAgree",
								label: "Sec A",
								format: "percent",
								readOnly: true,
								source: PERCEPTION_SOURCE,
							},
							{
								key: "section2PercentAgree",
								label: "Sec B",
								format: "percent",
								readOnly: true,
								source: PERCEPTION_SOURCE,
							},
							{
								key: "section3PercentAgree",
								label: "Sec C",
								format: "percent",
								readOnly: true,
								source: PERCEPTION_SOURCE,
							},
							{
								key: "section4PercentAgree",
								label: "Sec D",
								format: "percent",
								readOnly: true,
								source: PERCEPTION_SOURCE,
							},
							{
								key: "section5PercentAgree",
								label: "Sec E",
								format: "percent",
								readOnly: true,
								source: PERCEPTION_SOURCE,
							},
							{
								key: "section6PercentAgree",
								label: "Sec F",
								format: "percent",
								readOnly: true,
								source: PERCEPTION_SOURCE,
							},
							{
								key: "highestPercentAgree",
								label: "Highest %",
								format: "percent",
								readOnly: true,
							},
							{
								key: "lowestPercentAgree",
								label: "Lowest %",
								format: "percent",
								readOnly: true,
							},
							{ key: "rangePts", label: "Range (pts)", readOnly: true },
							{
								key: "consistency",
								label: "Consistency",
								options: ["CONSISTENT", "VARIANT"],
								readOnly: true,
							},
						],
						emptyText: "No section comparison filed",
					},
				},
			],
		},
		{
			title: "4. Findings and Action Plan",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "findings.summary",
							label: "Summary of Findings",
							multiline: true,
						},
						{
							key: "findings.commonFeedbackThemes",
							label: "Common Feedback Themes",
							multiline: true,
						},
					],
				},
				{
					type: "table",
					table: {
						path: "actionRows",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add action row",
						columns: [
							{
								key: "cloCode",
								label: "CLO",
								source: COURSE_SOURCE,
							},
							{ key: "findingGap", label: "Finding / Gap", multiline: true },
							{
								key: "action",
								label: "Action",
								multiline: true,
								readOnly: true,
								source: CQI_SOURCE,
							},
							{
								key: "responsible",
								label: "Responsible",
								readOnly: true,
								source: CQI_SOURCE,
							},
							{
								key: "targetDate",
								label: "Target Date",
								format: "date",
								readOnly: true,
								source: CQI_SOURCE,
							},
						],
						emptyText: "No actions recorded",
					},
				},
			],
		},
		{
			title: "5. Validation",
			signatures: [
				{
					role: "Consolidated by (Program Office / Course Coordinator)",
					nameKey: "signatures.consolidatedBy.name",
					designationKey: "signatures.consolidatedBy.designation",
					dateKey: "signatures.consolidatedBy.date",
				},
				{
					role: "Reviewed by (Program Chair)",
					nameKey: "signatures.programChair.name",
					designationKey: "signatures.programChair.designation",
					dateKey: "signatures.programChair.date",
				},
				{
					role: "Noted by (Dean)",
					nameKey: "signatures.dean.name",
					designationKey: "signatures.dean.designation",
					dateKey: "signatures.dean.date",
				},
			],
		},
	],
};

/** CLO Attainment Summary: Full Term by Year-Level Cohort. */
export const cloAttainmentSummaryLayout: FormLayout = {
	title: "CLO Attainment Summary: Full Term by Year-Level Cohort",
	metadata: [
		{ label: "Phase", value: "CHECK" },
		{ label: "Evidence", value: "Direct" },
		{ label: "Deadline", value: "4 weeks post-term" },
		{ label: "Retention", value: "5 years" },
	],
	approval: "Program Chair review.",
	purpose:
		"Present full-term CLO attainment by assessment type and year-level cohort against the 70% benchmark.",
	sections: [
		{
			title: "1. Course and Term Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "course.code",
							label: "Course Code",
							readOnly: true,
							source: COURSE_SOURCE,
						},
						{
							key: "course.title",
							label: "Course Title",
							readOnly: true,
							source: COURSE_SOURCE,
						},
						{
							key: "term.schoolYear",
							label: "Academic Year",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{
							key: "program.name",
							label: "Program",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{
							key: "sectionCode",
							label: "Section(s)",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "yearLevelCohort",
							label: "Year",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{
							key: "facultyName",
							label: "Faculty",
							readOnly: true,
							source: RAW_CLO_SOURCE,
						},
						{ key: "term.semester", label: "Semester", readOnly: true },
						{
							key: "dateCompleted",
							label: "Date Completed",
							format: "date",
							readOnly: true,
						},
						{
							key: "dateSubmittedToPc",
							label: "Date Submitted to Program Chair",
							format: "date",
							readOnly: true,
						},
					],
				},
			],
		},
		{
			title: "Attainment Table (repeat for Years 1–4; benchmark ≥70%)",
			blocks: [
				{
					type: "table",
					table: {
						path: "rows",
						columns: [
							{
								key: "cloCode",
								label: "CLO Code",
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
								key: "cloDescription",
								label: "CLO Statement",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "examPct",
								label: "Exam/Quiz (%)",
								format: "percent",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "atPct",
								label: "Rubric Project (%)",
								format: "percent",
								readOnly: true,
								source: `${COURSE_SOURCE}; ${PORTFOLIO_SOURCE}`,
							},
							{
								key: "tlaPct",
								label: "Performance Task (%)",
								format: "percent",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "outputPct",
								label: "Portfolio (%)",
								format: "percent",
								readOnly: true,
								source: `${COURSE_SOURCE}; ${PORTFOLIO_SOURCE}`,
							},
							{
								key: "weightedAvgPct",
								label: "Full-Term CLO Attainment (%)",
								format: "percent",
								readOnly: true,
								source: COURSE_SOURCE,
							},
							{
								key: "cloAttainmentRatePct",
								label: "CLO Attainment Rate (%)",
								format: "percent",
								readOnly: true,
								source: RAW_CLO_SOURCE,
							},
							{ key: "level", label: "Level", readOnly: true },
							{ key: "status", label: "Status ≥70%", readOnly: true },
						],
						filedColumns: [
							{ key: "cloCode", label: "CLO Code" },
							{ key: "ploCode", label: "PLO" },
							{ key: "cloDescription", label: "CLO Statement" },
							{ key: "examPct", label: "Exam/Quiz (%)", format: "percent" },
							{ key: "atPct", label: "Rubric Project (%)", format: "percent" },
							{ key: "tlaPct", label: "Perf. Task (%)", format: "percent" },
							{ key: "outputPct", label: "Portfolio (%)", format: "percent" },
							{
								key: "weightedAvgPct",
								label: "Full-Term CLO Att (%)",
								format: "percent",
							},
							{
								key: "cloAttainmentRatePct",
								label: "CLO Attainment Rate (%)",
								format: "percent",
							},
							{ key: "level", label: "Level" },
							{ key: "status", label: "Status ≥70%" },
						],
						emptyText: "No CLO attainment recorded",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "summary.averagePct",
							label: "Cohort Average",
							format: "percent",
							readOnly: true,
						},
						{
							key: "summary.cloAttainmentRatePct",
							label:
								"CLO Attainment Rate (% of Assessed Students Meeting CLO Target (Default >=70%; equals Enrolled at 100% completeness))",
							format: "percent",
							readOnly: true,
						},
						{ key: "summary.level", label: "Cohort Level", readOnly: true },
						{
							key: "summary.belowCount",
							label: "CLOs Below Benchmark",
							readOnly: true,
						},
						{
							key: "summary.totalCount",
							label: "CLOs Assessed",
							readOnly: true,
						},
					],
				},
			],
		},
		{
			title: "2. Attainment Level Summary",
			blocks: [
				{
					type: "table",
					table: {
						columns: [
							{ key: "level", label: "Level" },
							{ key: "range", label: "Range" },
							{ key: "descriptor", label: "Descriptor" },
							{ key: "action", label: "Action" },
						],
						staticRows: [
							{
								level: "Exceptional",
								range: "85–100%",
								descriptor: "Exceeded",
								action: "Document as best practice",
							},
							{
								level: "Proficient",
								range: "70–84%",
								descriptor: "Met",
								action: "Continue; record as sustained",
							},
							{
								level: "Basic",
								range: "60–69%",
								descriptor: "Approaching",
								action: "Faculty review; flag in CAR",
							},
							{
								level: "Below Basic",
								range: "<60%",
								descriptor: "Not met",
								action: "Mandatory CQI plan with root cause analysis",
							},
						],
					},
				},
				{ type: "note", text: "Certification" },
			],
			signatures: [
				{
					role: "Prepared by (Faculty)",
					nameKey: "signatures.preparedBy.name",
					designationKey: "signatures.preparedBy.designation",
					dateKey: "signatures.preparedBy.date",
				},
				{
					role: "Reviewed by (Program Chair)",
					nameKey: "signatures.reviewedBy.name",
					designationKey: "signatures.reviewedBy.designation",
					dateKey: "signatures.reviewedBy.date",
				},
			],
		},
	],
};

/** Student Exit Survey: PLO Attainment Questionnaire. */
export const studentExitQuestionnaireLayout: FormLayout = {
	title: "Student Exit Survey: PLO Attainment Questionnaire",
	metadata: [
		{ label: "Phase", value: "CHECK" },
		{ label: "Evidence", value: "Indirect" },
		{ label: "Deadline", value: "End of each term, before grades" },
		{ label: "Retention", value: "5 years" },
	],
	approval: "Program Chair verifies the tally.",
	purpose:
		"Collect anonymous student ratings of perceived PLO attainment and provide the Program Office scoring and tally guide.",
	sections: [
		{
			title: "Part I: Respondent Profile (anonymous)",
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
						{ key: "header.yearLevel", label: "Year" },
						{ key: "header.section", label: "Section" },
						{ key: "header.date", label: "Date", format: "date" },
					],
				},
			],
		},
		{
			title: "Part II: Scale",
			blocks: [
				{
					type: "table",
					table: {
						columns: [
							{ key: "rating", label: "Rating" },
							{ key: "label", label: "Meaning" },
						],
						staticRows: AGREEMENT_SCALE_ROWS,
					},
				},
			],
		},
		{
			title: "Part III: PLO Items",
			blocks: [
				{
					type: "table",
					table: {
						path: "ploRows",
						editable: true,
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "statement",
								label:
									"I feel I have developed [PLO statement] through this semester's coursework.",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "rating",
								label: "Rating",
								options: ["5", "4", "3", "2", "1"],
							},
						],
						filedColumns: [
							{ key: "ploCode", label: "PLO" },
							{
								key: "statement",
								label:
									'"I feel I have developed [PLO statement] through this semester\'s coursework."',
							},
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
						],
						emptyText: "No PLO ratings filed",
					},
				},
			],
		},
		{
			title: "Part IV: Comments (optional)",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "comments.helpedMost",
							label: "1. What helped most?",
							multiline: true,
						},
						{
							key: "comments.lowRatingReasons",
							label: "2. Explain ratings of 1–2",
							multiline: true,
						},
						{
							key: "comments.suggestedChanges",
							label: "3. Suggested changes",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "Part V: Scoring Guide (Program Office)",
			blocks: [
				{
					type: "note",
					text: "% A+SA = (n₄+n₅) ÷ N × 100. Mean = Σ(rating × count) ÷ N. Pool counts; never average percentages.",
				},
				{
					type: "table",
					table: {
						columns: [
							{ key: "mean", label: "Mean" },
							{ key: "interpretation", label: "Interpretation" },
							{
								key: "perceivedAttainment",
								label: "Perceived Attainment",
							},
						],
						staticRows: EXIT_INTERPRETATION_ROWS,
					},
				},
				{ type: "note", text: "Tally and Summary" },
				{
					type: "fields",
					fields: [
						{
							key: "tally.program",
							label: "Program",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{ key: "tally.respondentGroup", label: "Respondent Group" },
						{
							key: "tally.academicYear",
							label: "Academic Year",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{ key: "tally.term", label: "Term" },
					],
				},
				{
					type: "table",
					table: {
						path: "tallyRows",
						columns: [
							...EXIT_TALLY_COLUMNS,
							{
								key: "interpretation",
								label: "Interpretation",
								readOnly: true,
							},
						],
						filedColumns: [
							...EXIT_TALLY_FILED_COLUMNS,
							{ key: "interpretation", label: "Interpretation" },
						],
						emptyText: "No PLO tally filed",
					},
				},
				{ type: "note", text: "Tally Certification" },
			],
			signatures: [
				{
					role: "Tallied by",
					nameKey: "signatures.talliedBy.name",
					designationKey: "signatures.talliedBy.designation",
					dateKey: "signatures.talliedBy.date",
				},
				{
					role: "Verified by (Program Chair)",
					nameKey: "signatures.programChair.name",
					designationKey: "signatures.programChair.designation",
					dateKey: "signatures.programChair.date",
				},
			],
		},
	],
};

/** Student Exit Survey: PLO Attainment Summary by Year Level. */
export const studentExitSurveyLayout: FormLayout = {
	title: "Student Exit Survey: PLO Attainment Summary by Year Level",
	metadata: [
		{ label: "Phase", value: "CHECK / ACT" },
		{ label: "Evidence", value: "Indirect" },
		{ label: "Deadline", value: "After survey closes each term" },
		{ label: "Retention", value: "5 years" },
	],
	approval: 'Dean ("Noted by"); AQAU receives.',
	purpose:
		"Summarize PLO perception results and response rates by year level, compare pooled results, and record analysis and action.",
	sections: [
		{
			title: "Section A: Program and Response Information",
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
							key: "header.semesterAcademicYear",
							label: "Academic Year / Term",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{
							key: "header.dateAdministered",
							label: "Survey Period / Date Administered",
							format: "date",
						},
						{ key: "header.preparedBy", label: "Prepared by" },
					],
				},
				{
					type: "table",
					table: {
						path: "responseRows",
						columns: [
							{ key: "yearLevel", label: "Year Level", readOnly: true },
							{
								key: "enrolled",
								label: "Enrolled",
								readOnly: true,
							},
							{
								key: "respondents",
								label: "Respondents",
								readOnly: true,
								source: EXIT_QUESTIONNAIRE_SOURCE,
							},
							{
								key: "responseRatePct",
								label: "Response Rate (%)",
								format: "percent",
								readOnly: true,
							},
						],
						staticRows: [
							{ yearLevel: "1st" },
							{ yearLevel: "2nd" },
							{ yearLevel: "3rd" },
							{ yearLevel: "4th" },
							{ yearLevel: "5th" },
							{ yearLevel: "TOTAL" },
						],
						emptyText: "No year-level response counts filed",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "header.totalEnrolled",
							label: "Total Enrolled",
							readOnly: true,
						},
						{
							key: "header.totalRespondents",
							label: "Total Respondents",
							readOnly: true,
							source: EXIT_QUESTIONNAIRE_SOURCE,
						},
						{
							key: "header.responseRatePct",
							label: "Overall Response Rate",
							format: "percent",
							readOnly: true,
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
					text: "% A+SA = (n₄+n₅) ÷ N × 100. Mean = Σ(rating × count) ÷ N. For all levels, pool counts; never average percentages.",
				},
				{
					type: "table",
					table: {
						columns: [
							{ key: "mean", label: "Mean" },
							{ key: "interpretation", label: "Interpretation" },
							{
								key: "perceivedAttainment",
								label: "Perceived Attainment",
							},
						],
						staticRows: EXIT_INTERPRETATION_ROWS,
					},
				},
			],
		},
		{
			title: "Section C.1–C.4: Tabulation (one table per year level)",
			headingLevel: 4,
			blocks: [
				{
					type: "table",
					table: {
						path: "year1Rows",
						columns: [
							...EXIT_TALLY_COLUMNS,
							{
								key: "targetMet",
								label: "Target Met? ≥80%",
								format: "yesNo",
								readOnly: true,
							},
						],
						filedColumns: [
							...EXIT_TALLY_FILED_COLUMNS,
							{ key: "targetMet", label: "Target Met? ≥80%", format: "yesNo" },
						],
						emptyText: "No Year 1 PLO tally filed",
					},
				},
				{ type: "note", text: "Section C.2: Year 2 Tabulation" },
				{
					type: "table",
					table: {
						path: "year2Rows",
						columns: [
							...EXIT_TALLY_COLUMNS,
							{
								key: "targetMet",
								label: "Target Met? ≥80%",
								format: "yesNo",
								readOnly: true,
							},
						],
						filedColumns: [
							...EXIT_TALLY_FILED_COLUMNS,
							{ key: "targetMet", label: "Target Met? ≥80%", format: "yesNo" },
						],
						emptyText: "No Year 2 PLO tally filed",
					},
				},
				{ type: "note", text: "Section C.3: Year 3 Tabulation" },
				{
					type: "table",
					table: {
						path: "year3Rows",
						columns: [
							...EXIT_TALLY_COLUMNS,
							{
								key: "targetMet",
								label: "Target Met? ≥80%",
								format: "yesNo",
								readOnly: true,
							},
						],
						filedColumns: [
							...EXIT_TALLY_FILED_COLUMNS,
							{ key: "targetMet", label: "Target Met? ≥80%", format: "yesNo" },
						],
						emptyText: "No Year 3 PLO tally filed",
					},
				},
				{ type: "note", text: "Section C.4: Year 4 Tabulation" },
				{
					type: "table",
					table: {
						path: "year4Rows",
						columns: [
							...EXIT_TALLY_COLUMNS,
							{
								key: "targetMet",
								label: "Target Met? ≥80%",
								format: "yesNo",
								readOnly: true,
							},
						],
						filedColumns: [
							...EXIT_TALLY_FILED_COLUMNS,
							{ key: "targetMet", label: "Target Met? ≥80%", format: "yesNo" },
						],
						emptyText: "No Year 4 PLO tally filed",
					},
				},
			],
		},
		{
			title: "Section D: PLO Matrix by Year Level",
			blocks: [
				{
					type: "table",
					table: {
						path: "ploRows",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "y1PercentAgree",
								label: "Y1 %A+SA",
								format: "percent",
								readOnly: true,
							},
							{
								key: "y1AvgRating",
								label: "Y1 Mean",
								readOnly: true,
								source: EXIT_QUESTIONNAIRE_SOURCE,
							},
							{
								key: "y2PercentAgree",
								label: "Y2 %A+SA",
								format: "percent",
								readOnly: true,
							},
							{
								key: "y2AvgRating",
								label: "Y2 Mean",
								readOnly: true,
								source: EXIT_QUESTIONNAIRE_SOURCE,
							},
							{
								key: "y3PercentAgree",
								label: "Y3 %A+SA",
								format: "percent",
								readOnly: true,
							},
							{
								key: "y3AvgRating",
								label: "Y3 Mean",
								readOnly: true,
								source: EXIT_QUESTIONNAIRE_SOURCE,
							},
							{
								key: "y4PercentAgree",
								label: "Y4 %A+SA",
								format: "percent",
								readOnly: true,
							},
							{
								key: "y4AvgRating",
								label: "Y4 Mean",
								readOnly: true,
								source: EXIT_QUESTIONNAIRE_SOURCE,
							},
							{
								key: "allPercentAgree",
								label: "All %A+SA",
								format: "percent",
								readOnly: true,
							},
							{ key: "allMeanRating", label: "All Mean", readOnly: true },
						],
						emptyText: "No PLO ratings recorded",
					},
				},
			],
		},
		{
			title: "Section E: Analysis and Action Plan",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "analysis.plosMeetingTarget",
							label: "1. PLOs meeting target",
							multiline: true,
						},
						{
							key: "analysis.plosBelowTarget",
							label: "2. PLOs below target (year, courses)",
							multiline: true,
						},
						{
							key: "analysis.yearLevelTrend",
							label: "3. Year-level trend",
							multiline: true,
						},
						{
							key: "divergenceInvestigationNotes",
							label: "4. Cross-check with direct assessment",
							multiline: true,
						},
						{
							key: "qualitativeThemes",
							label: "5. Comment themes",
							multiline: true,
						},
					],
				},
				{
					type: "table",
					table: {
						path: "actionRows",
						editable: true,
						columns: [
							{ key: "ploCode", label: "PLO", readOnly: true },
							{ key: "yearLevel", label: "Year Level", readOnly: true },
							{ key: "finding", label: "Finding", multiline: true },
							{
								key: "action",
								label: "Action",
								multiline: true,
								readOnly: true,
								source: CQI_SOURCE,
							},
							{
								key: "personResponsible",
								label: "Person Responsible",
								readOnly: true,
								source: CQI_SOURCE,
							},
							{
								key: "timeline",
								label: "Timeline",
								readOnly: true,
								source: CQI_SOURCE,
							},
						],
						emptyText: "No actions recorded",
					},
				},
			],
		},
		{
			title: "Section F: Certification",
			signatures: [
				{
					role: "Prepared by (Program Office Staff / Coordinator)",
					nameKey: "signatures.preparedBy.name",
					designationKey: "signatures.preparedBy.designation",
					dateKey: "signatures.preparedBy.date",
				},
				{
					role: "Reviewed by (Program Chair)",
					nameKey: "signatures.reviewedBy.name",
					designationKey: "signatures.reviewedBy.designation",
					dateKey: "signatures.reviewedBy.date",
				},
				{
					role: "Noted by (Dean)",
					nameKey: "signatures.dean.name",
					designationKey: "signatures.dean.designation",
					dateKey: "signatures.dean.date",
				},
				{
					role: "Received by AQAU (date)",
					dateKey: "signatures.aqau.date",
				},
			],
		},
	],
};

/** Student Exit Interview (Graduating Students). */
export const studentExitInterviewLayout: FormLayout = {
	title: "Student Exit Interview (Graduating Students)",
	metadata: [
		{ label: "Phase", value: "CHECK" },
		{ label: "Evidence", value: "Indirect" },
		{ label: "Deadline", value: "Final term, before graduation" },
		{ label: "Retention", value: "5 years" },
	],
	approval: "Interviewer and student signatures only.",
	purpose:
		"Record a graduating student's PLO self-assessment, program and OJT experience, open-ended feedback, and interviewer follow-up notes.",
	sections: [
		{
			title: "Section A: Instructions",
			blocks: [
				{
					type: "note",
					text: "One-on-one; the student fills Sections C–D. The interviewer records Section E and flags concerns in Section F.",
				},
			],
		},
		{
			title: "Section B: Student and Interview Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{ key: "header.studentName", label: "Name (optional)" },
						{ key: "header.studentId", label: "Student ID" },
						{
							key: "header.major",
							label: "Major",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{ key: "header.block", label: "Block" },
						{
							key: "header.expectedGraduationTerm",
							label: "Expected Graduation Term",
						},
						{ key: "header.interviewer", label: "Interviewer" },
						{ key: "header.position", label: "Position" },
						{ key: "header.date", label: "Date", format: "date" },
						{ key: "header.mode", label: "Mode" },
						{
							key: "header.ojtHost",
							label: "OJT Host",
							readOnly: true,
							source: OJT_SOURCE,
						},
					],
				},
				{
					type: "checklist",
					items: [
						{ key: "plans.relatedEmployment", label: "Related employment" },
						{ key: "plans.unrelatedEmployment", label: "Unrelated employment" },
						{ key: "plans.licensureReview", label: "Licensure review" },
						{ key: "plans.furtherStudies", label: "Further studies" },
						{ key: "plans.business", label: "Business" },
						{ key: "plans.undecided", label: "Undecided" },
						{ key: "plans.other", label: "Other" },
					],
				},
				{
					type: "fields",
					fields: [
						{ key: "plans.otherDetails", label: "Other plan (specify)" },
					],
				},
			],
		},
		{
			title: "Section C: PLO Self-Assessment",
			description:
				"5 Full · 4 Advanced · 3 Moderate · 2 Basic · 1 Introductory",
			blocks: [
				{
					type: "table",
					table: {
						path: "ploRows",
						editable: true,
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "statement",
								label: "Program Learning Outcome Statement",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "rating",
								label: "Rating",
								options: ["5", "4", "3", "2", "1"],
							},
						],
						filedColumns: [
							{ key: "ploCode", label: "PLO" },
							{ key: "statement", label: "Program Learning Outcome Statement" },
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
						],
						emptyText: "No PLO self-assessment filed",
					},
				},
			],
		},
		{
			title: "Section D: Program and OJT Experience",
			description:
				"Use the Section C scale: 5 Full · 4 Advanced · 3 Moderate · 2 Basic · 1 Introductory. Select N/A when not applicable.",
			blocks: [
				{
					type: "table",
					table: {
						path: "experienceRows",
						editable: true,
						maxRows: 7,
						staticRows: [
							{
								itemNo: "1",
								statement: "Courses and requirements prepared me for practice",
							},
							{
								itemNo: "2",
								statement: "OJT gave enough opportunity to apply learning",
							},
							{
								itemNo: "3",
								statement: "Faculty gave adequate guidance and mentoring",
							},
							{
								itemNo: "4",
								statement: "Curriculum kept pace with professional standards",
							},
							{
								itemNo: "5",
								statement: "Program prepared me for licensure exam",
							},
							{
								itemNo: "6",
								statement: "Support services supported my learning",
							},
							{
								itemNo: "7",
								statement: "Overall, I feel prepared for my career",
							},
						],
						columns: [
							{ key: "itemNo", label: "No.", readOnly: true },
							{ key: "statement", label: "Statement", readOnly: true },
							{
								key: "rating",
								label: "Rating",
								options: ["5", "4", "3", "2", "1", "N/A"],
							},
						],
						filedColumns: [
							{ key: "itemNo", label: "No." },
							{ key: "statement", label: "Statement" },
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
						emptyText: "No program and OJT experience ratings filed",
					},
				},
			],
		},
		{
			title: "Section E: Open-Ended Questions",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "openEnded.programStrengths",
							label: "1. Program Strengths",
							multiline: true,
						},
						{
							key: "openEnded.areasForImprovement",
							label: "2. Areas for Improvement",
							multiline: true,
						},
						{
							key: "openEnded.ojtExperience",
							label: "3. OJT Experience",
							multiline: true,
						},
						{
							key: "openEnded.suggestions",
							label: "4. Suggestions",
							multiline: true,
						},
						{
							key: "openEnded.postGraduationPlans",
							label: "5. Post-Graduation Plans",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "Section F: Interviewer's Notes",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "interviewerNotes.observations",
							label: "Observations",
							multiline: true,
						},
						{
							key: "interviewerNotes.followUpRequired",
							label: "Follow-up Required",
							format: "yesNo",
						},
						{
							key: "interviewerNotes.referredTo",
							label: "Referred to",
							multiline: true,
						},
						{
							key: "interviewerNotes.actionTaken",
							label: "Action Taken",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "Section G: Certification",
			signatures: [
				{
					role: "Interviewer",
					nameKey: "signatures.interviewer.name",
					designationKey: "header.position",
					dateKey: "signatures.interviewer.date",
				},
				{
					role: "Student",
					nameKey: "signatures.student.name",
					dateKey: "signatures.student.date",
				},
			],
		},
	],
};

// TODO: confirm proposed keys for the four layouts whose backend payloads are not implemented yet.
