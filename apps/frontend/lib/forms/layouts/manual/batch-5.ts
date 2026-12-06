import type { Column, FormLayout, LayoutBlock } from "../types";

// NOTE: Source annotations use manual titles so layouts survive catalog renumbering.
const PROGRAM_SOURCE = "↪ F01";
const CURRICULUM_SOURCE = "↪ F03";
const CALENDAR_SOURCE = "↪ F05";
const REGISTRY_SOURCE = "↪ F06";
const CAR_SOURCE = "↪ F23";
const PLO_SUMMARY_SOURCE = "↪ F25";
const COHORT_SOURCE = "↪ F26";
const GAP_SOURCE = "↪ F27";
const CQI_SOURCE = "↪ F28";
const IMPLEMENTATION_SOURCE = "↪ F07";
const CTL_SOURCE = "↪ F30";
const APAR_SOURCE = "↪ F29";
const ALUMNI_SURVEY_SOURCE = "↪ F31";
const ALUMNI_REPORT_SOURCE = "↪ F32";
const PARTNER_SOURCE = "↪ F33";
const EMPLOYER_SURVEY_SOURCE = "↪ F34";
const EMPLOYER_REPORT_SOURCE = "↪ F35";
const PAC_SOURCE = "↪ F37";
const COLLEGE_PAC_SOURCE = "↪ F38";
const SYSTEMIC_SOURCE = "↪ F39";

const AGREEMENT_RATING_COLUMNS: Column[] = [
	{ key: "rating5", label: "5 SA", format: "yesNo" },
	{ key: "rating4", label: "4 A", format: "yesNo" },
	{ key: "rating3", label: "3 N", format: "yesNo" },
	{ key: "rating2", label: "2 D", format: "yesNo" },
	{ key: "rating1", label: "1 SD", format: "yesNo" },
];

const DEMONSTRATED_RATING_COLUMNS: Column[] = [
	{ key: "rating5", label: "5 HD", format: "yesNo" },
	{ key: "rating4", label: "4 D", format: "yesNo" },
	{ key: "rating3", label: "3 MD", format: "yesNo" },
	{ key: "rating2", label: "2 SD", format: "yesNo" },
	{ key: "rating1", label: "1 ND", format: "yesNo" },
	{ key: "ratingNa", label: "N/A", format: "yesNo" },
];

const AGREEMENT_SCALE_ROWS = [
	{
		rating: "5",
		scale: "Strongly Agree",
		description:
			"I clearly developed this outcome and use it with confidence in my work.",
	},
	{
		rating: "4",
		scale: "Agree",
		description: "I developed this outcome to a good extent.",
	},
	{
		rating: "3",
		scale: "Neutral",
		description: "I am unsure, or I developed this outcome only partly.",
	},
	{
		rating: "2",
		scale: "Disagree",
		description: "I developed very little of this outcome.",
	},
	{
		rating: "1",
		scale: "Strongly Disagree",
		description: "I did not develop this outcome through the program.",
	},
];

const DEMONSTRATED_SCALE_ROWS = [
	{
		rating: "5",
		scale: "Highly Demonstrated",
		description:
			"Consistently demonstrated at a high level; performs independently and could guide others.",
	},
	{
		rating: "4",
		scale: "Demonstrated",
		description:
			"Demonstrated in most work situations at the level expected for the position.",
	},
	{
		rating: "3",
		scale: "Moderately Demonstrated",
		description: "Demonstrated in some work situations; still needs guidance.",
	},
	{
		rating: "2",
		scale: "Slightly Demonstrated",
		description: "Rarely demonstrated; needs close supervision.",
	},
	{
		rating: "1",
		scale: "Not Demonstrated",
		description: "Not demonstrated even when the work called for it.",
	},
	{
		rating: "N/A",
		scale: "Not Applicable / Unable to Observe",
		description:
			"The graduates' work has not given me the opportunity to observe this.",
	},
];

const MEAN_INTERPRETATION_ROWS = [
	{
		range: "4.21–5.00",
		interpretation: "Strongly Agree / Highly Demonstrated",
		meaning: "Very high perceived attainment",
	},
	{
		range: "3.41–4.20",
		interpretation: "Agree / Demonstrated",
		meaning: "High perceived attainment",
	},
	{
		range: "2.61–3.40",
		interpretation: "Neutral / Moderately Demonstrated",
		meaning: "Moderate perceived attainment",
	},
	{
		range: "1.81–2.60",
		interpretation: "Disagree / Slightly Demonstrated",
		meaning: "Low perceived attainment",
	},
	{
		range: "1.00–1.80",
		interpretation: "Strongly Disagree / Not Demonstrated",
		meaning: "Very low perceived attainment",
	},
];

const INDUSTRY_PERFORMANCE_STATEMENTS = [
	{
		number: "1",
		statement:
			"The interns were adequately prepared for the responsibilities of the OJT / internship.",
	},
	{
		number: "2",
		statement:
			"The interns showed professionalism (punctuality, attitude, appropriate conduct) suitable to our workplace.",
	},
	{
		number: "3",
		statement:
			"The interns' competencies met the expectations of our organization.",
	},
	{
		number: "4",
		statement:
			"The interns worked well with co-workers and followed workplace rules and safety procedures.",
	},
	{
		number: "5",
		statement:
			"We would consider hiring or recommending these interns for future employment.",
	},
	{
		number: "6",
		statement:
			"Overall, the program's curriculum appears responsive to the needs of our organization / industry.",
	},
];

const EMPLOYER_SATISFACTION_STATEMENTS = [
	{
		number: "1",
		statement:
			"The graduates were adequately prepared for the demands of their job when hired.",
	},
	{
		number: "2",
		statement:
			"The graduates show professionalism, work ethic, and integrity in the workplace.",
	},
	{
		number: "3",
		statement:
			"The graduates compare favorably with graduates of other institutions in similar positions.",
	},
	{
		number: "4",
		statement:
			"The graduates adapt well to new technologies, procedures, and changes in the workplace.",
	},
	{
		number: "5",
		statement:
			"We are satisfied with the overall performance of JMCFI graduates of this program.",
	},
	{
		number: "6",
		statement:
			"We would hire more JMCFI graduates of this program in the future.",
	},
	{
		number: "7",
		statement:
			"The program's curriculum appears responsive to the current needs of our industry.",
	},
];

function signature(role: string, key: string) {
	return {
		role,
		nameKey: `signatures.${key}.name`,
		designationKey: `signatures.${key}.designation`,
		dateKey: `signatures.${key}.date`,
	};
}

function distributionBlock(title: string, options: string[]): LayoutBlock {
	return {
		type: "table",
		table: {
			title,
			columns: [
				{ key: "option", label: "Option", readOnly: true },
				{ key: "count", label: "No.", readOnly: true },
				{ key: "percent", label: "%", readOnly: true },
			],
			// shortcut: profile options are printed templates until per-option counts are persisted.
			staticRows: options.map((option) => ({ option, count: "", percent: "" })),
		},
	};
}

// shortcut: APAR manual-only sections have no service payload yet; replace these paths when persistence lands.
export const annualProgramReportLayout: FormLayout = {
	title: "Annual Program Assessment Report (APAR)",
	metadata: [
		{ label: "Phase", value: "ACT" },
		{ label: "Evidence", value: "Direct + Indirect" },
		{ label: "Retention", value: "Permanent" },
	],
	approval: 'Dean reviews and endorses; up to VPAA ("Noted by").',
	purpose:
		"Consolidate one academic year of program assessment results into a single report: how well each year-level cohort attained the CLOs and PLOs, how results changed over time, what stakeholders said, how the program compares with its benchmarks, and what the program will do next AY. Benchmark ≥ 70% CLO/PLO attainment for all year levels unless an approved higher target applies.",
	sections: [
		{
			title: "Part 1: Program Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "program.code",
							label: "Program Code",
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
							key: "term.schoolYear",
							label: "Academic Year",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{
							key: "term.semester",
							label: "Reporting Semester",
							readOnly: true,
						},
						{
							key: "dueDate",
							label: "Report Due Date",
							readOnly: true,
							source: APAR_SOURCE,
						},
						{
							key: "part1.programChair",
							label: "Program Chair",
							readOnly: true,
							source: CALENDAR_SOURCE,
						},
						{
							key: "part1.dean",
							label: "Dean",
							readOnly: true,
							source: REGISTRY_SOURCE,
						},
						{ key: "part1.accreditationStatus", label: "Accreditation Status" },
						{
							key: "part1.ploCount",
							label: "No. of PLOs",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{
							key: "part1.coursesOffered",
							label: "No. of Courses Offered (AY)",
							readOnly: true,
							source: CURRICULUM_SOURCE,
						},
						{
							key: "part1.carsFiled",
							label: "No. of CARs Filed",
							readOnly: true,
							source: CAR_SOURCE,
						},
						{
							key: "part1.dateSubmittedToDean",
							label: "Date Submitted to Dean",
							format: "date",
						},
						{
							key: "part1.graduateCount",
							label: "No. of Graduates (AY)",
							readOnly: true,
						},
					],
				},
				{
					type: "table",
					table: {
						path: "part1.enrollmentRows",
						title: "Enrollment",
						columns: [
							{ key: "semester", label: "Semester", readOnly: true },
							{ key: "year1", label: "Year 1", readOnly: true },
							{ key: "year2", label: "Year 2", readOnly: true },
							{ key: "year3", label: "Year 3", readOnly: true },
							{ key: "year4", label: "Year 4", readOnly: true },
						],
						emptyText: "No enrollment filed",
					},
				},
			],
		},
		{
			title: "Part 2: Executive Summary",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "part2.plosMet",
							label: "PLOs MET (all year levels)",
							readOnly: true,
							source: PLO_SUMMARY_SOURCE,
						},
						{
							key: "part2.closMet",
							label: "CLOs MET (all CARs)",
							readOnly: true,
							source: CAR_SOURCE,
						},
						{
							key: "part2.programAverage",
							label: "Program Average Attainment",
							format: "percent",
							readOnly: true,
							source: PLO_SUMMARY_SOURCE,
						},
						{
							key: "part2.changeVsPreviousAy",
							label: "Change vs. Previous AY",
							readOnly: true,
							source: APAR_SOURCE,
						},
						{
							key: "part2.cqiOpened",
							label: "CQI Entries Opened",
							readOnly: true,
							source: CQI_SOURCE,
						},
						{
							key: "part2.cqiClosed",
							label: "CQI Entries Closed",
							readOnly: true,
							source: CTL_SOURCE,
						},
						{
							key: "part2.escalations",
							label: "Escalations (Enhanced / Systemic)",
							readOnly: true,
							source: SYSTEMIC_SOURCE,
						},
						{
							key: "part2.surveysMeetingThreshold",
							label: "Stakeholder Surveys Meeting ≥60% Response",
							readOnly: true,
							source: APAR_SOURCE,
						},
						{
							key: "part2.summaryParagraph",
							label:
								"Summary of the Year — Key Results, Major Gaps, and Main Actions for Next AY",
							multiline: true,
						},
					],
				},
				{
					// shortcut: APAR saves do not yet accept KPI value edits; wire dashboard updates before enabling manual entry.
					type: "table",
					table: {
						path: "kpis",
						title: "Generated Assessment Indicators",
						editable: true,
						readOnlyWhenTrue: "computed",
						columns: [
							{ key: "code", label: "Code", readOnly: true },
							{ key: "label", label: "Indicator", readOnly: true },
							{
								key: "value",
								label: "Value",
								format: "percent",
							},
							{
								key: "benchmark",
								label: "Benchmark",
								format: "percent",
								readOnly: true,
							},
							{
								key: "status",
								label: "Status",
								readOnly: true,
								source: APAR_SOURCE,
							},
							{ key: "computed", label: "Computed", readOnly: true },
							{ key: "required", label: "Required", readOnly: true },
						],
						emptyText: "No indicators recorded",
					},
				},
			],
		},
		{
			title: "Part 3: Cohort CLO/PLO Attainment Tracking Sheet",
			description:
				"Mandatory. Year-level Cohort CLO Average is the average of CAR Part 3 Weighted CLO Averages for CLOs mapped to the PLO in that year level. I-P-D stages come from the curriculum map.",
			blocks: [
				{
					type: "checklist",
					items: [
						{
							key: "attachments.cohort_tracking",
							label: "Cohort Tracking Sheet",
							source: COHORT_SOURCE,
						},
						{
							key: "attachments.clo_attainment_summary_s1",
							label: "CLO Attainment Summary (Semester 1)",
							source: "↪ F18",
						},
						{
							key: "attachments.clo_attainment_summary_s2",
							label: "CLO Attainment Summary (Semester 2)",
							source: "↪ F18",
						},
						{
							key: "attachments.plo_attainment_summary",
							label: "PLO Attainment Summary",
							source: PLO_SUMMARY_SOURCE,
						},
						{
							key: "attachments.cqi_action_plan_current",
							label: "CQI Action Plan (Current)",
							source: CQI_SOURCE,
						},
						{
							key: "attachments.cqi_action_plan_prior",
							label: "CQI Action Plan (Prior)",
							source: CQI_SOURCE,
						},
						{
							key: "attachments.course_assessment_report_s1",
							label: "Course Assessment Report (Semester 1)",
							source: CAR_SOURCE,
						},
						{
							key: "attachments.course_assessment_report_s2",
							label: "Course Assessment Report (Semester 2)",
							source: CAR_SOURCE,
						},
						{
							key: "attachments.closing_the_loop",
							label: "Closing-the-Loop Report",
							source: CTL_SOURCE,
						},
					],
				},
				{
					type: "table",
					table: {
						path: "part3.cohortRows",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "year1Avg",
								label: "Year 1 Cohort CLO Avg",
								format: "percent",
								readOnly: true,
								source: CAR_SOURCE,
							},
							{
								key: "year1Ipd",
								label: "Year 1 I-P-D",
								readOnly: true,
								source: CURRICULUM_SOURCE,
							},
							{
								key: "year2Avg",
								label: "Year 2 Cohort CLO Avg",
								format: "percent",
								readOnly: true,
								source: CAR_SOURCE,
							},
							{
								key: "year2Ipd",
								label: "Year 2 I-P-D",
								readOnly: true,
								source: CURRICULUM_SOURCE,
							},
							{
								key: "year3Avg",
								label: "Year 3 Cohort CLO Avg",
								format: "percent",
								readOnly: true,
								source: CAR_SOURCE,
							},
							{
								key: "year3Ipd",
								label: "Year 3 I-P-D",
								readOnly: true,
								source: CURRICULUM_SOURCE,
							},
							{
								key: "year4Avg",
								label: "Year 4 Cohort CLO Avg",
								format: "percent",
								readOnly: true,
								source: CAR_SOURCE,
							},
							{
								key: "year4Ipd",
								label: "Year 4 I-P-D",
								readOnly: true,
								source: CURRICULUM_SOURCE,
							},
							{
								key: "trend",
								label: "Trend",
								readOnly: true,
								source: COHORT_SOURCE,
							},
							{
								key: "status",
								label: "Status",
								readOnly: true,
								source: PLO_SUMMARY_SOURCE,
							},
						],
						filedColumns: [
							{ key: "ploCode", label: "PLO" },
							{
								key: "y1",
								label: "Y1 Avg % / IPD",
								joinKeys: ["year1Avg", "year1Ipd"],
								joinWith: " / ",
							},
							{
								key: "y2",
								label: "Y2 Avg % / IPD",
								joinKeys: ["year2Avg", "year2Ipd"],
								joinWith: " / ",
							},
							{
								key: "y3",
								label: "Y3 Avg % / IPD",
								joinKeys: ["year3Avg", "year3Ipd"],
								joinWith: " / ",
							},
							{
								key: "y4",
								label: "Y4 Avg % / IPD",
								joinKeys: ["year4Avg", "year4Ipd"],
								joinWith: " / ",
							},
							{ key: "trend", label: "Trend" },
							{ key: "status", label: "Status" },
						],
						emptyText: "No cohort attainment filed",
					},
				},
				{
					type: "table",
					table: {
						title: "Attainment Tracking Rules",
						columns: [
							{ key: "rule", label: "Rule", readOnly: true },
							{ key: "definition", label: "Definition", readOnly: true },
						],
						staticRows: [
							{
								rule: "Trend",
								definition:
									"↑ more than +2 pp; ↓ more than −2 pp; → within ±2 pp, compared with the same year level in the prior AY.",
							},
							{
								rule: "Status",
								definition:
									"MET = every year level with data ≥ benchmark; NOT MET = any year level below benchmark.",
							},
							{
								rule: "Program Average",
								definition:
									"Average of the PLO rows in each column. Add Year 5 columns for five-year programs.",
							},
						],
					},
				},
			],
		},
		{
			title: "Part 4: CLO/PLO Narrative",
			blocks: [
				{
					type: "table",
					table: {
						path: "part4.cloSummaryRows",
						title: "4.1 CLO Attainment Summary by Year Level",
						columns: [
							{ key: "yearLevel", label: "Year Level", readOnly: true },
							{
								key: "coursesCars",
								label: "No. of Courses / CARs",
								readOnly: true,
								source: CAR_SOURCE,
							},
							{
								key: "closAssessed",
								label: "No. of CLOs Assessed",
								readOnly: true,
								source: CAR_SOURCE,
							},
							{
								key: "closMet",
								label: "No. of CLOs MET",
								readOnly: true,
								source: CAR_SOURCE,
							},
							{
								key: "closNotMet",
								label: "No. of CLOs NOT MET",
								readOnly: true,
								source: CAR_SOURCE,
							},
							{
								key: "pctMet",
								label: "% of CLOs MET",
								format: "percent",
								readOnly: true,
								source: CAR_SOURCE,
							},
						],
						emptyText: "No CLO summary filed",
					},
				},
				{
					type: "table",
					table: {
						path: "part4.ploNarrativeRows",
						title: "4.2 PLO Attainment — Direct and Indirect Two-Signal Rule",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "directPct",
								label: "Direct",
								format: "percent",
								readOnly: true,
								source: PLO_SUMMARY_SOURCE,
							},
							{
								key: "indirectPct",
								label: "Indirect",
								format: "percent",
								readOnly: true,
								source: GAP_SOURCE,
							},
							{
								key: "divergence20",
								label: "Divergence ≥20 pp?",
								format: "yesNo",
								readOnly: true,
								source: GAP_SOURCE,
							},
							{
								key: "status",
								label: "Status",
								readOnly: true,
								source: PLO_SUMMARY_SOURCE,
							},
							{
								key: "narrative",
								label:
									"Narrative — Evidence, Driving Courses/CLOs, and Explanation",
								multiline: true,
							},
						],
						emptyText: "No PLO narrative filed",
					},
				},
				{
					type: "note",
					text: "Direct attainment sets status at ≥70%. Indirect attainment uses the ≥80% Agree/Strongly Agree target and a ≥60% response-rate rule; below 60%, use Direct only and explain this in the narrative.",
				},
				{
					type: "fields",
					fields: [
						{
							key: "narratives.c1FullYearPloSummary",
							label: "C1 — Full-Year PLO Summary",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "Part 5: Trend Analysis",
			blocks: [
				{
					type: "table",
					table: {
						path: "part5.trendRows",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "ayMinus2Avg",
								label: "AY-2 Program Avg",
								format: "percent",
								readOnly: true,
								source: APAR_SOURCE,
							},
							{
								key: "ayMinus1Avg",
								label: "AY-1 Program Avg",
								format: "percent",
								readOnly: true,
								source: APAR_SOURCE,
							},
							{
								key: "thisAyAvg",
								label: "This AY Program Avg",
								format: "percent",
								readOnly: true,
								source: PLO_SUMMARY_SOURCE,
							},
							{
								key: "changePp",
								label: "Change vs. Last AY (pp)",
								readOnly: true,
								source: APAR_SOURCE,
							},
							{
								key: "threeYearTrend",
								label: "3-Year Trend",
								readOnly: true,
								source: COHORT_SOURCE,
							},
							{
								key: "consecutiveNotMet",
								label: "Consec. NOT MET",
								readOnly: true,
								source: GAP_SOURCE,
							},
							{
								key: "interpretation",
								label: "Interpretation",
								multiline: true,
							},
						],
						filedColumns: [
							{ key: "ploCode", label: "PLO" },
							{ key: "ayMinus2Avg", label: "AY-2 Avg %", format: "percent" },
							{ key: "ayMinus1Avg", label: "AY-1 Avg %", format: "percent" },
							{ key: "thisAyAvg", label: "This AY Avg %", format: "percent" },
							{ key: "changePp", label: "Change (pp)" },
							{ key: "consecutiveNotMet", label: "Consec. NOT MET (0–3)" },
							{ key: "threeYearTrend", label: "3-Year Trend" },
							{ key: "interpretation", label: "Interpretation" },
						],
						emptyText: "No trend analysis filed",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "part5.trendNarrative",
							label:
								"Trend Narrative — Improving/Declining Cohorts, Persistent Gaps, and CQI Effects",
							multiline: true,
						},
					],
				},
				{
					type: "note",
					text: "Two consecutive NOT MET results require Enhanced Monitoring; three require a Systemic Gap Report.",
				},
			],
		},
		{
			title: "Part 6: Stakeholder Feedback",
			blocks: [
				{
					type: "table",
					table: {
						path: "part6.stakeholderRows",
						editable: true,
						columns: [
							{ key: "group", label: "Stakeholder Group", readOnly: true },
							{ key: "instrument", label: "Instrument / Form", readOnly: true },
							{
								key: "respondents",
								label: "No. of Respondents",
								readOnly: true,
							},
							{
								key: "responseRatePct",
								label: "Response Rate",
								format: "percent",
								readOnly: true,
							},
							{
								key: "meets60",
								label: "≥60%?",
								format: "yesNo",
								readOnly: true,
							},
							{
								key: "keyFindings",
								label: "Key Findings (PLO-related)",
								multiline: true,
							},
							{
								key: "action",
								label: "Implication / Action for the Program",
								multiline: true,
							},
						],
						filedColumns: [
							{ key: "group", label: "Stakeholder Group" },
							{ key: "instrument", label: "Instrument / Form" },
							{ key: "respondents", label: "No. of Respondents" },
							{
								key: "responseRatePct",
								label: "Response %",
								format: "percent",
							},
							{ key: "meets60", label: "≥60%?" },
							{ key: "keyFindings", label: "Key Findings (PLO-related)" },
							{ key: "action", label: "Implication / Action for the Program" },
						],
						emptyText: "No stakeholder feedback filed",
					},
				},
				{
					type: "table",
					table: {
						title: "Stakeholder Source Guide",
						columns: [
							{ key: "group", label: "Stakeholder Group", readOnly: true },
							{ key: "source", label: "Canonical Source", readOnly: true },
						],
						staticRows: [
							{
								group: "Students (all year levels) — Exit Survey",
								source: "↪ F20",
							},
							{
								group: "Graduating students — Exit Interview",
								source: "↪ F22",
							},
							{
								group: "Alumni — Tracer Study",
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								group: "Employers",
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								group: "Industry / OJT partners",
								source: PARTNER_SOURCE,
							},
							{
								group: "Program Advisory Council (PAC)",
								source: `${PAC_SOURCE}; ${COLLEGE_PAC_SOURCE}`,
							},
							{
								group: "Faculty",
								source: CAR_SOURCE,
							},
						],
					},
				},
				{
					type: "note",
					text: "Results from groups below the 60% response rate are reported for information only and are not used in the two-signal rule.",
				},
				{
					type: "fields",
					fields: [
						{
							key: "narratives.c3IndirectEvidence",
							label: "C3 — Indirect Evidence",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "Part 7: Benchmark Comparison",
			blocks: [
				{
					type: "table",
					table: {
						path: "part7.benchmarkRows",
						editable: true,
						columns: [
							{ key: "indicator", label: "Indicator", readOnly: true },
							{
								key: "programResult",
								label: "Program Result (This AY)",
								readOnly: true,
								source: APAR_SOURCE,
							},
							{ key: "internalTarget", label: "Internal Target / Benchmark" },
							{
								key: "externalBenchmark",
								label:
									"External Benchmark — National, Peer, or CHED/AUN-QA Source",
								multiline: true,
							},
							{
								key: "gapPp",
								label: "Gap (pp)",
								readOnly: true,
								source: APAR_SOURCE,
							},
							{ key: "remark", label: "Remark", multiline: true },
						],
						emptyText: "No benchmark comparison filed",
					},
				},
				{
					type: "table",
					table: {
						title: "Benchmark Indicators",
						columns: [
							{ key: "indicator", label: "Indicator", readOnly: true },
							{ key: "source", label: "Canonical Source", readOnly: true },
						],
						staticRows: [
							{
								indicator: "Program Average PLO Attainment (%)",
								source: PLO_SUMMARY_SOURCE,
							},
							{
								indicator: "% of PLOs MET",
								source: PLO_SUMMARY_SOURCE,
							},
							{
								indicator: "% of CLOs MET",
								source: CAR_SOURCE,
							},
							{
								indicator:
									"Licensure / board exam passing rate (if applicable)",
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								indicator: "Graduation rate (on-time completion)",
								source: COHORT_SOURCE,
							},
							{
								indicator: "Employment rate of graduates (Tracer)",
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								indicator: "Student retention rate (Year 1 → Year 2)",
								source: COHORT_SOURCE,
							},
							{ indicator: "Other", source: APAR_SOURCE },
						],
					},
				},
				{
					type: "note",
					text: "Gap = Program Result − Benchmark; a negative value is below benchmark. Write N/A for indicators that do not apply.",
				},
			],
		},
		{
			title: "Part 8: CQI Status",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "part8.carriedOver",
							label: "CQI Entries Carried Over",
							readOnly: true,
							source: CQI_SOURCE,
						},
						{
							key: "part8.newEntries",
							label: "New Entries This AY",
							readOnly: true,
							source: CQI_SOURCE,
						},
						{
							key: "part8.closed",
							label: "CLOSED",
							readOnly: true,
							source: CTL_SOURCE,
						},
						{
							key: "part8.openReassess",
							label: "OPEN — Re-assess",
							readOnly: true,
							source: CTL_SOURCE,
						},
						{
							key: "part8.openNotImplemented",
							label: "OPEN — Not Implemented",
							readOnly: true,
							source: CTL_SOURCE,
						},
						{
							key: "part8.escalated",
							label: "Escalated (Enhanced / Systemic)",
							readOnly: true,
							source: CTL_SOURCE,
						},
					],
				},
				{
					type: "table",
					table: {
						path: "part8.majorActions",
						title: "Major CQI Actions Completed This AY and Their Effect",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "cohort",
								label: "Cohort",
								readOnly: true,
								source: CQI_SOURCE,
							},
							{
								key: "actionTaken",
								label: "Action Taken (CQI Entry No.)",
								readOnly: true,
								source: CQI_SOURCE,
							},
							{
								key: "beforeAfter",
								label: "Result (Before → After)",
								readOnly: true,
								source: IMPLEMENTATION_SOURCE,
							},
							{
								key: "loopStatus",
								label: "Loop Status",
								readOnly: true,
								source: CTL_SOURCE,
							},
							{
								key: "evidence",
								label: "Evidence",
								readOnly: true,
								source: CTL_SOURCE,
							},
						],
						emptyText: "No major CQI actions filed",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "narratives.c4CqiInterventions",
							label: "C4 — CQI Interventions",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "Part 9: Recommendations and Action Plan for Next AY",
			blocks: [
				{
					type: "table",
					table: {
						path: "part9.recommendations",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add recommendation",
						columns: [
							{
								key: "ploArea",
								label: "PLO / Area",
								readOnly: true,
								source: GAP_SOURCE,
							},
							{ key: "action", label: "Recommended Action", multiline: true },
							{ key: "basis", label: "Basis (Part of This Report)" },
							{ key: "personResponsible", label: "Person Responsible" },
							{ key: "targetDate", label: "Target Date", format: "date" },
							{ key: "kpi", label: "KPI / Success Indicator", multiline: true },
						],
						emptyText: "No recommendations filed",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "narratives.c5Recommendations",
							label: "C5 — Recommendations",
							multiline: true,
						},
					],
				},
				{
					type: "note",
					text: "Actions on PLO/cohort gaps must also be entered in the next CQI Action Plan; curriculum changes require the program's curriculum review process.",
				},
			],
		},
		{
			title: "Part 10: Certification",
			signatures: [
				signature("Prepared by (Program Chair)", "programChair"),
				signature("Reviewed and Endorsed by (Dean)", "dean"),
				signature("Received by (AQAU)", "aqau"),
				signature("Noted by (VPAA)", "vpaa"),
			],
		},
	],
};

// shortcut: CTL program-wide summary and evidence index are declarative until the service persists them.
export const closingTheLoopLayout: FormLayout = {
	title: "Closing-the-Loop (CTL) Report with Identify Section",
	metadata: [
		{ label: "Phase", value: "ACT" },
		{ label: "Evidence", value: "Direct + Indirect" },
		{ label: "Retention", value: "Permanent" },
	],
	approval: "No approval signature; AQAU Officer receives.",
	purpose:
		"Document that confirmed gaps were closed, verifying five conditions per CQI entry: gap confirmed, root cause analysed, intervention fully implemented, re-assessment shows measurable improvement, and all evidence filed. A loop marked CLOSED without re-assessment data is non-compliant and returned. Includes the mandatory Identify step feeding the next PLAN phase.",
	sections: [
		{
			title: "Section A: Program and Submission Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "program.code",
							label: "Program Code",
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
							key: "term.schoolYear",
							label: "Academic Year",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{
							key: "term.semester",
							label: "Reporting Semester",
							readOnly: true,
						},
						{
							key: "sectionA.programChair",
							label: "Program Chair",
							readOnly: true,
							source: CALENDAR_SOURCE,
						},
						{
							key: "sectionA.entriesDue",
							label: "No. of CQI Entries Due for Closure",
							readOnly: true,
							source: CQI_SOURCE,
						},
						{
							key: "sectionA.gapReportDate",
							label: "Gap Analysis Report Used (Date)",
							format: "date",
							readOnly: true,
							source: GAP_SOURCE,
						},
						{
							key: "sectionA.ploSummaryDate",
							label: "PLO Attainment Summary Used (Date)",
							format: "date",
							readOnly: true,
							source: PLO_SUMMARY_SOURCE,
						},
						{
							key: "sectionA.carsUsed",
							label: "No. of CARs Used",
							readOnly: true,
							source: CAR_SOURCE,
						},
						{
							key: "sectionA.dateSubmitted",
							label: "Date Submitted to AQAU",
							format: "date",
						},
						{
							key: "sectionA.aqauReceiptDate",
							label: "AQAU Receipt Date",
							format: "date",
						},
						{
							key: "sectionA.submittedOnTime",
							label: "Submitted on Time?",
							format: "yesNo",
							readOnly: true,
							source: CTL_SOURCE,
						},
					],
				},
			],
		},
		{
			title: "Section B: Five Conditions for Closure",
			description:
				"Verify every condition for each CQI entry. ALL FIVE must be verified before a loop can be CLOSED.",
			blocks: [
				{
					type: "table",
					table: {
						title: "Condition Verification Guide",
						columns: [
							{ key: "condition", label: "Condition", readOnly: true },
							{ key: "mustShow", label: "What Must Be Shown", readOnly: true },
							{
								key: "evidence",
								label: "Where to Get the Evidence",
								readOnly: true,
							},
						],
						filedColumns: [
							{ key: "condition", label: "Condition" },
							{ key: "mustShow", label: "Must Show" },
							{ key: "evidence", label: "Evidence Source" },
						],
						staticRows: [
							{
								condition: "1. Gap data confirmed (CHECK)",
								mustShow:
									"The PLO/cohort was NOT MET in the baseline cycle, with attainment % and gap recorded.",
								evidence: `${GAP_SOURCE}; ${PLO_SUMMARY_SOURCE}; ${CAR_SOURCE}`,
							},
							{
								condition: "2. Root cause analysis completed",
								mustShow:
									"A root-cause category (1–6) was assigned and supported by evidence.",
								evidence: `${GAP_SOURCE}; ${CQI_SOURCE}; ${CAR_SOURCE}`,
							},
							{
								condition: "3. Intervention fully implemented",
								mustShow:
									"The named action was carried out as written — not merely planned or partly done.",
								evidence: `${CQI_SOURCE}; ${IMPLEMENTATION_SOURCE}; revised syllabus, materials, schedules, attendance, minutes`,
							},
							{
								condition: "4. Re-assessment shows measurable improvement",
								mustShow:
									"Re-assessed attainment is higher than baseline (Change >0 pp) AND the CQI KPI is met, normally ≥70%.",
								evidence: `Next-cycle ${PLO_SUMMARY_SOURCE}; ${GAP_SOURCE}; ${CAR_SOURCE}`,
							},
							{
								condition: "5. CTL filed with all evidence",
								mustShow:
									"Every document cited for Conditions 1–4 is listed in the B5 Evidence Index and is on file.",
								evidence: "B5 Evidence Index of this report",
							},
						],
					},
				},
				{
					type: "table",
					table: {
						title: "Re-assessment Computation",
						columns: [
							{ key: "item", label: "Item", readOnly: true },
							{ key: "rule", label: "Rule", readOnly: true },
						],
						staticRows: [
							{
								item: "Change (pp)",
								rule: "Current Att (%) [re-assessed, next cycle] − Prior Att (%) [baseline when the gap was found].",
							},
							{
								item: "Attainment basis",
								rule: "Use Direct attainment for both values; composite values are never used to close a loop.",
							},
							{
								item: "Example",
								rule: "Prior 64.5%; Current 72.3%; Change +7.8 pp; KPI ≥70% met → Condition 4 = YES.",
							},
						],
					},
				},
				{
					type: "table",
					table: {
						title: "Root-Cause Categories",
						columns: [
							{ key: "number", label: "No.", readOnly: true },
							{ key: "category", label: "Category", readOnly: true },
						],
						staticRows: [
							{ number: "1", category: "Curriculum Design" },
							{ number: "2", category: "Instruction & Pedagogy" },
							{ number: "3", category: "Assessment Design" },
							{ number: "4", category: "Student Factors" },
							{ number: "5", category: "Resources & Tools" },
							{ number: "6", category: "Industry & Field Alignment" },
						],
					},
				},
				{ type: "note", text: "B1: Gap Baseline and Re-assessment Results" },
				{
					type: "table",
					table: {
						path: "rows",
						title: "Baseline, Re-assessment, and Per-entry Verification Values",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add Row",
						columns: [
							{
								key: "cqiEntryId",
								label: "CQI Entry No.",
								readOnly: false,
								source: CQI_SOURCE,
							},
							{
								key: "ploCode",
								label: "PLO Code",
								readOnly: false,
								source: PROGRAM_SOURCE,
							},
							{
								key: "ploDescription",
								label: "PLO Statement",
								readOnly: false,
								multiline: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "cohortYearLevel",
								label: "Cohort (Year Level)",
								readOnly: false,
								source: CQI_SOURCE,
							},
							{
								key: "gapFindingAndEvidence",
								label: "Gap Finding & Evidence (Att %, Gap pp)",
								multiline: true,
							},
							{
								key: "rootCauseCategory",
								label: "Root Cause Category",
								readOnly: false,
								source: CQI_SOURCE,
							},
							{
								key: "interventionImplementedText",
								label: "Intervention Implemented (Not Planned)",
								multiline: true,
							},
							{
								key: "priorAttainmentPct",
								label: "Prior Att.",
								format: "percent",
							},
							{
								key: "currentAttainmentPct",
								label: "Current Att. (Re-assessed)",
								format: "percent",
							},
							{
								key: "changePp",
								label: "Change (pp)",
								readOnly: true,
								source: CTL_SOURCE,
							},
							{
								key: "cloEvidence",
								label: "CLO Evidence from CARs (Course–CLO: Prior → Current)",
								multiline: true,
								source: CAR_SOURCE,
							},
							{
								key: "conditions12Met",
								label: "Conditions 1–2 Met?",
								format: "yesNo",
							},
							{
								key: "condition3Met",
								label: "Condition 3 Met?",
								format: "yesNo",
							},
							{
								key: "condition4Met",
								label: "Condition 4 Met?",
								format: "yesNo",
							},
							{
								key: "condition5Met",
								label: "Condition 5 Met?",
								format: "yesNo",
							},
							{
								key: "loopStatus",
								label: "Loop Status",
								readOnly: true,
								source: CTL_SOURCE,
							},
							{
								key: "nextStepIfOpen",
								label: "Next Step if OPEN",
								options: [
									"Carry to next CQI Action Plan",
									"Enhanced Monitoring",
									"Systemic Gap Report",
								],
							},
						],
						filedColumns: [
							{ key: "cqiEntryId", label: "Entry No." },
							{ key: "ploCode", label: "PLO" },
							{ key: "cohortYearLevel", label: "Cohort" },
							{
								key: "gapFindingAndEvidence",
								label: "Gap Finding (Att %, Gap)",
							},
							{ key: "rootCauseCategory", label: "Root Cause" },
							{
								key: "interventionImplementedText",
								label: "Intervention Implemented",
							},
							{
								key: "priorAttainmentPct",
								label: "Prior %",
								format: "percent",
							},
							{
								key: "currentAttainmentPct",
								label: "Current %",
								format: "percent",
							},
							{ key: "changePp", label: "Change" },
							{ key: "cloEvidence", label: "CLO Evidence" },
						],
						emptyText: "No loop closure recorded",
					},
				},
				{ type: "note", text: "B2: Condition Verification and Loop Status" },
				{
					type: "note",
					text: "Per-entry Conditions 1–2, 3, 4, 5, Loop Status, and Next Step values are the verification columns in the B1 table.",
				},
				{
					type: "table",
					table: {
						title: "Loop Status Rules",
						columns: [
							{ key: "status", label: "Status", readOnly: true },
							{ key: "rule", label: "Rule", readOnly: true },
						],
						staticRows: [
							{
								status: "CLOSED",
								rule: "All five conditions are YES.",
							},
							{
								status: "OPEN — Recheck",
								rule: "Intervention implemented but Condition 4 is not met.",
							},
							{
								status: "OPEN — Not Done",
								rule: "Condition 3 is not met.",
							},
							{
								status: "Every OPEN loop",
								rule: "Carry into the next CQI Action Plan with its escalation level.",
							},
						],
					},
				},
				{ type: "note", text: "B3: Program-Wide PLO Re-assessment" },
				{
					type: "table",
					table: {
						path: "programWideReassessment",
						editable: true,
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "priorAyPct",
								label: "Prior AY Full-Year PLO Att.",
								format: "percent",
								readOnly: true,
								source: PLO_SUMMARY_SOURCE,
							},
							{
								key: "currentAyPct",
								label: "Current AY Full-Year PLO Att.",
								format: "percent",
								readOnly: true,
								source: PLO_SUMMARY_SOURCE,
							},
							{
								key: "changePp",
								label: "Change (pp)",
								readOnly: true,
								source: CTL_SOURCE,
							},
							{
								key: "indirectPct",
								label: "Current Indirect",
								format: "percent",
								readOnly: true,
								source: GAP_SOURCE,
							},
							{
								key: "status",
								label: "Current Status",
								readOnly: true,
								source: PLO_SUMMARY_SOURCE,
							},
							{
								key: "hadLoop",
								label: "Had a Loop?",
								format: "yesNo",
								readOnly: true,
								source: CQI_SOURCE,
							},
							{ key: "remark", label: "Remark", multiline: true },
						],
						filedColumns: [
							{ key: "ploCode", label: "PLO" },
							{
								key: "priorAyPct",
								label: "Prior AY % (F25)",
								format: "percent",
							},
							{ key: "currentAyPct", label: "Current AY %", format: "percent" },
							{ key: "changePp", label: "Change" },
							{
								key: "indirectPct",
								label: "Indirect % (F27)",
								format: "percent",
							},
							{ key: "status", label: "Status" },
							{ key: "hadLoop", label: "Had a Loop?" },
							{ key: "remark", label: "Remark" },
						],
						emptyText: "No program-wide re-assessment filed",
					},
				},
				{ type: "note", text: "B4: Loop Closure Summary" },
				{
					type: "fields",
					fields: [
						{
							key: "summary.loopsDue",
							label: "Loops Due for Closure",
							readOnly: true,
							source: CTL_SOURCE,
						},
						{
							key: "summary.closed",
							label: "CLOSED",
							readOnly: true,
							source: CTL_SOURCE,
						},
						{
							key: "summary.openRecheck",
							label: "OPEN — Recheck",
							readOnly: true,
							source: CTL_SOURCE,
						},
						{
							key: "summary.openNotDone",
							label: "OPEN — Not Done",
							readOnly: true,
							source: CTL_SOURCE,
						},
						{
							key: "summary.escalated",
							label: "Escalated to Systemic Gap Report",
							readOnly: true,
							source: SYSTEMIC_SOURCE,
						},
						{
							key: "summary.closureRatePct",
							label: "Closure Rate",
							format: "percent",
							readOnly: true,
							source: CTL_SOURCE,
						},
					],
				},
				{
					type: "note",
					text: "Closure Rate = No. of loops CLOSED ÷ No. of loops due for closure × 100.",
				},
				{ type: "note", text: "B5: Evidence Index" },
				{
					type: "table",
					table: {
						path: "evidenceIndex",
						editable: true,
						addable: true,
						removable: true,
						maxRows: 10,
						addLabel: "Add evidence",
						columns: [
							{ key: "number", label: "No.", readOnly: true },
							{
								key: "cqiEntryId",
								label: "CQI Entry No.",
								readOnly: true,
								source: CQI_SOURCE,
							},
							{
								key: "conditionSupported",
								label: "Condition Supported (1–4)",
								readOnly: true,
							},
							{
								key: "documentTitle",
								label: "Document / Evidence Title",
								multiline: true,
							},
							{
								key: "formSource",
								label: "Form / Source",
								readOnly: true,
								source: CTL_SOURCE,
							},
							{ key: "date", label: "Date", format: "date" },
							{
								key: "location",
								label: "Location (File Name, Folder, or Link)",
								multiline: true,
							},
						],
						filedColumns: [
							{ key: "number", label: "No." },
							{ key: "cqiEntryId", label: "F28 Entry" },
							{ key: "conditionSupported", label: "Condition (1–4)" },
							{ key: "documentTitle", label: "Document Title" },
							{ key: "formSource", label: "Form / Source" },
							{ key: "date", label: "Date" },
							{ key: "location", label: "Location" },
						],
						emptyText: "No evidence indexed",
					},
				},
				{
					type: "table",
					table: {
						title: "B4. Loop Closure Summary",
						staticRows: [
							{
								loopsDue: "",
								closed: "",
								openRecheck: "",
								openNotDone: "",
								escalatedF39: "",
								closureRatePct: "",
							},
						],
						columns: [
							{ key: "loopsDue", label: "Loops Due" },
							{ key: "closed", label: "Closed" },
							{ key: "openRecheck", label: "Open: Recheck" },
							{ key: "openNotDone", label: "Open: Not Done" },
							{ key: "escalatedF39", label: "Escalated F39" },
							{ key: "closureRatePct", label: "Closure Rate %" },
						],
					},
				},
				{
					type: "table",
					table: {
						title: "B2. Condition Verification and Loop Status",
						path: "rows",
						columns: [
							{ key: "cqiEntryId", label: "Entry No." },
							{ key: "ploCode", label: "PLO" },
							{ key: "cohortYearLevel", label: "Cohort" },
							{ key: "conditions12Met", label: "Cond. 1–2" },
							{ key: "condition3Met", label: "Cond. 3" },
							{ key: "condition4Met", label: "Cond. 4" },
							{ key: "condition5Met", label: "Cond. 5" },
							{ key: "loopStatus", label: "Loop Status" },
							{ key: "nextStepIfOpen", label: "Next Step if Open" },
						],
					},
				},
			],
		},
		{
			title: "Section C: Identify Step (mandatory)",
			description:
				"MANDATORY. This section bridges ACT and the next PLAN phase; findings become the first input to the next AY Program Advisory Council meeting agenda.",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "identify.c1PriorCycleKpisAchieved",
							label:
								"C1. Were All Prior CQI KPIs Achieved? Which Were Not, Why, and What Follow-Up Is Needed?",
							multiline: true,
						},
						{
							key: "identify.c2PreviouslyMetDeclining",
							label:
								"C2. Are Previously MET PLOs Declining? Which Cohorts and What Early Action Is Needed?",
							multiline: true,
						},
						{
							key: "identify.c3ExternalShifts",
							label:
								"C3. Have New CHED Issuances, Accreditation Feedback, or Industry Shifts Introduced Uncaptured Quality Gaps?",
							multiline: true,
						},
						{
							key: "identify.c4ProactiveImprovements",
							label:
								"C4. Proactive Improvement Opportunities for Next AY Not Triggered by Benchmark Failure",
							multiline: true,
						},
					],
				},
			],
			signatures: [
				signature("Submitted by (Program Chair)", "programChair"),
				signature("Received by (AQAU Officer)", "aqau"),
			],
		},
	],
};

// shortcut: survey drafts start with empty canonical rows; upgrade when program-matrix and fixed-item seeding lands.
export const alumniAttainmentSurveyLayout: FormLayout = {
	title: "Graduate / Alumni PLO and PEO Attainment Survey",
	metadata: [
		{ label: "Phase", value: "CHECK (Periodic)" },
		{ label: "Evidence", value: "Indirect" },
		{ label: "Deadline", value: "Annually" },
		{ label: "Retention", value: "5 years" },
	],
	approval: "Program Chair verifies the tally.",
	purpose:
		"Collect graduate and alumni perceptions of how well the program developed the PLOs (graduates at least 6 months after graduation) and the PEOs (alumni 5 or more years after graduation), supplying indirect PLO evidence to the gap analysis, alumni tracer, PEO attainment, and annual program reports. About 15 minutes; responses are reported only in summary form.",
	sections: [
		{
			title: "Part I: Respondent Profile",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "part1.program",
							label: "Name of Program",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{ key: "part1.name", label: "Name (Optional)" },
						{ key: "part1.yearGraduated", label: "Year Graduated" },
						{
							key: "part1.currentPosition",
							label: "Current Position / Designation",
						},
						{
							key: "part1.currentOrganization",
							label: "Current Organization / Institution",
						},
						{
							key: "part1.yearsSinceGraduation",
							label: "1. Years Since Graduation",
							options: [
								"6 months to less than 1 year",
								"1–2 years",
								"3–4 years",
								"5 years or more",
							],
						},
						{
							key: "part1.employmentStatus",
							label: "2. Current Employment Status",
							options: [
								"Employed",
								"Self-employed",
								"Entrepreneur / business owner",
								"Further studies",
								"Seeking employment",
								"Other",
							],
						},
						{
							key: "part1.timeToFirstJob",
							label: "3. Time to First Job After Graduation",
							options: [
								"Within 6 months",
								"7–12 months",
								"More than 1 year",
								"Not yet employed",
								"Not applicable",
							],
						},
						{
							key: "part1.firstJobRelated",
							label: "3a. Was Your FIRST Job Related to Your Field of Study?",
							options: ["Yes", "Partially", "No"],
						},
						{
							key: "part1.currentWorkRelated",
							label: "4. Is Your CURRENT Work Related to Your Field of Study?",
							options: ["Yes", "Partially", "No"],
						},
						{
							key: "part1.licensure",
							label: "5. Professional Licensure",
							options: [
								"Licensed / registered professional",
								"Preparing for the board exam",
								"Not licensed",
								"Not applicable to my program",
							],
						},
						{
							key: "part1.promoted",
							label:
								"6. Promoted or Given Higher Responsibilities Since Your First Job?",
							options: ["Yes", "No", "Not applicable"],
						},
						{
							key: "part1.professionalDevelopment",
							label:
								"7. Joined Professional Development Activities After Graduation?",
							options: ["Yes", "No"],
						},
						{
							key: "part1.furtherStudies",
							label: "8. Pursued Further Studies?",
							options: [
								"Graduate degree (enrolled or completed)",
								"Certificate / short course",
								"None",
							],
						},
					],
				},
				{
					type: "note",
					text: "If you graduated less than 6 months ago, please do not answer this survey yet.",
				},
				{
					type: "table",
					table: {
						title: "Respondent Profile",
						staticRows: [
							{
								no: "1",
								question: "Years since graduation",
								options: "☐6 mo–<1 yr ☐1–2 ☐3–4 ☐5+",
							},
							{
								no: "2",
								question: "Employment status",
								options:
									"☐Employed ☐Self-employed ☐Business owner ☐Further studies ☐Seeking ☐Other",
							},
							{
								no: "3",
								question: "Time to first job",
								options: "☐≤6 mo ☐7–12 mo ☐>1 yr ☐Not yet ☐N/A",
							},
							{
								no: "3a",
								question: "First job related?",
								options: "☐Yes ☐Partially ☐No",
							},
							{
								no: "4",
								question: "Current work related?",
								options: "☐Yes ☐Partially ☐No",
							},
							{
								no: "5",
								question: "Licensure",
								options: "☐Licensed ☐Preparing ☐Not licensed ☐N/A",
							},
							{ no: "6", question: "Promoted?", options: "☐Yes ☐No ☐N/A" },
							{
								no: "7",
								question: "Professional development?",
								options: "☐Yes ☐No",
							},
							{
								no: "8",
								question: "Further studies",
								options: "☐Graduate degree ☐Certificate ☐None",
							},
						],
						columns: [
							{ key: "no", label: "No." },
							{ key: "question", label: "Question" },
							{ key: "options", label: "Options" },
						],
					},
				},
			],
		},
		{
			title: "Part II: PLO Attainment (all)",
			description:
				"All respondents. Indicate agreement with each statement and check ONE box per item.",
			blocks: [
				{
					type: "table",
					table: {
						title: "Rating Scale",
						columns: [
							{ key: "rating", label: "Rating", readOnly: true },
							{ key: "scale", label: "Scale", readOnly: true },
							{ key: "description", label: "Description", readOnly: true },
						],
						staticRows: AGREEMENT_SCALE_ROWS,
					},
				},
				{
					type: "table",
					table: {
						path: "part2.ploRows",
						editable: true,
						columns: [
							{
								key: "ploCode",
								label: "Item",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "statement",
								label: "Through My Education in the Program, I Have Developed…",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							...AGREEMENT_RATING_COLUMNS,
						],
						filedColumns: [
							{ key: "ploCode", label: "Item" },
							{
								key: "statement",
								label:
									'"Through my education in the program, I have developed [statement]."',
							},
							{ key: "rating5", label: "5 SA" },
							{ key: "rating4", label: "4 A" },
							{ key: "rating3", label: "3 N" },
							{ key: "rating2", label: "2 D" },
							{ key: "rating1", label: "1 SD" },
						],
						emptyText: "No canonical PLO survey rows seeded",
					},
				},
				{
					type: "note",
					text: "Program Office: insert each approved PLO statement exactly as written; add or delete rows to match the program's number of PLOs.",
				},
			],
		},
		{
			title: "Part II-A: Graduate Attributes (all)",
			description:
				"All respondents. Use the same rating scale and check ONE box per item.",
			blocks: [
				{
					type: "table",
					table: {
						path: "part2a.gaRows",
						editable: true,
						columns: [
							{
								key: "gaCode",
								label: "Item",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "statement",
								label: "Through My Education at JMCFI, I Have Developed…",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							...AGREEMENT_RATING_COLUMNS,
						],
						filedColumns: [
							{ key: "gaCode", label: "Item" },
							{
								key: "statement",
								label: '"…at JMCFI, I have developed [GA statement]."',
							},
							{ key: "rating5", label: "5 SA" },
							{ key: "rating4", label: "4 A" },
							{ key: "rating3", label: "3 N" },
							{ key: "rating2", label: "2 D" },
							{ key: "rating1", label: "1 SD" },
						],
						emptyText: "No canonical Graduate Attribute rows seeded",
					},
				},
				{
					type: "note",
					text: "Program Office: insert each approved institutional Graduate Attribute exactly as written.",
				},
			],
		},
		{
			title: "Part III: PEO Attainment (5+ years only)",
			description:
				"Alumni 5 or more years after graduation only. If you graduated LESS than five years ago, skip this part and go to Part IV.",
			blocks: [
				{
					type: "table",
					table: {
						path: "part3.peoRows",
						editable: true,
						groupBy: "peoCode",
						groupLabels: {
							PEO1: "PEO 1",
							PEO2: "PEO 2",
							PEO3: "PEO 3",
							PEO4: "PEO 4",
						},
						columns: [
							{
								key: "peoCode",
								label: "PEO",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "peoTitle",
								label: "PEO Title",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "peoStatement",
								label: "Approved PEO Statement",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "indicatorCode",
								label: "Item",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "indicatorStatement",
								label: "Observable Indicator (First Person)",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							...AGREEMENT_RATING_COLUMNS,
						],
						emptyText: "No canonical PEO indicator rows seeded",
					},
				},
				{
					type: "note",
					text: "Program Office: write two observable indicator items per PEO describing what alumni actually do in their work; add or delete PEO blocks to match the program's PEOs.",
				},
			],
		},
		{
			title: "Part IV: Open-Ended (optional)",
			description: "Optional.",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "part4.strengths",
							label:
								"1. Strengths — Major Strengths Contributing to Professional Development",
							multiline: true,
						},
						{
							key: "part4.usefulCompetencies",
							label:
								"2. PLO Development — Most Useful Competencies in Professional Practice",
							multiline: true,
						},
						{
							key: "part4.areasForImprovement",
							label:
								"3. Areas for Improvement — Competencies or Skills Needing Further Development",
							multiline: true,
						},
						{
							key: "part4.emergingIndustryNeeds",
							label:
								"4. Emerging Industry Needs — Knowledge, Technologies, or Competencies to Emphasize",
							multiline: true,
						},
						{
							key: "part4.peoDevelopment",
							label:
								"5. PEO Development — Additional Competencies or Qualities Needed Within Five Years",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "Part V: Scoring and Tabulation (Program Office)",
			description: "For Program Office use only.",
			blocks: [
				{
					type: "table",
					table: {
						title: "Scoring Guide",
						columns: [
							{ key: "item", label: "Item", readOnly: true },
							{ key: "formula", label: "Formula / Rule", readOnly: true },
						],
						staticRows: [
							{
								item: "PLO item",
								formula:
									"% A+SA = (n₄ + n₅) ÷ N × 100; Mean = (5n₅ + 4n₄ + 3n₃ + 2n₂ + 1n₁) ÷ N; N = respondents who answered the item.",
							},
							{
								item: "PEO",
								formula:
									"PEO % A+SA = Σ(n₄ + n₅) of all its items ÷ ΣN of all its items × 100. Count only respondents 5+ years after graduation; pool counts, never average percentages.",
							},
							{
								item: "Response rate",
								formula:
									"Respondents ÷ eligible graduates surveyed × 100. Use results in Composite only when ≥60%.",
							},
						],
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "part5.program",
							label: "Program",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{ key: "part5.batches", label: "Batch(es) Surveyed" },
						{
							key: "part5.eligibleGraduates",
							label: "Eligible Graduates (6+ Months)",
						},
						{ key: "part5.respondents", label: "Respondents" },
						{
							key: "part5.responseRatePct",
							label: "Response Rate",
							format: "percent",
							readOnly: true,
							source: ALUMNI_SURVEY_SOURCE,
						},
						{
							key: "part5.peoRespondents",
							label: "PEO Respondents (5+ Years)",
							readOnly: true,
							source: ALUMNI_SURVEY_SOURCE,
						},
					],
				},
				{
					type: "table",
					table: {
						path: "part5.tabulationRows",
						editable: true,
						columns: [
							{
								key: "item",
								label: "Item",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{ key: "count5", label: "5 SA" },
							{ key: "count4", label: "4 A" },
							{ key: "count3", label: "3 N" },
							{ key: "count2", label: "2 D" },
							{ key: "count1", label: "1 SD" },
							{
								key: "n",
								label: "N",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{
								key: "pctAgreeStronglyAgree",
								label: "% A+SA",
								format: "percent",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{
								key: "mean",
								label: "Mean",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{ key: "remarks", label: "Remarks", multiline: true },
						],
						emptyText: "No survey tally filed",
					},
				},
			],
			signatures: [
				signature("Tallied by", "talliedBy"),
				signature("Verified by (Program Chair)", "programChair"),
			],
		},
	],
};

// shortcut: tracer GA/PEO/theme sections are not in the periodic save schema yet; extend it before using them for entry.
export const alumniTracerLayout: FormLayout = {
	title: "Alumni Tracer Study Report (Consolidated F31)",
	metadata: [
		{ label: "Phase", value: "CHECK (Periodic)" },
		{ label: "Deadline", value: "Within 4 weeks after F31 closes" },
		{ label: "Retention", value: "Permanent" },
	],
	approval: "Dean review; AQAU receives.",
	purpose:
		"Validate PLO attainment quality and PEO alignment from the perspective of program graduates in the field by consolidating all Graduate / Alumni PLO and PEO Attainment Survey responses. Frame A covers the last 3 batches at least 6 months after graduation; Frame B covers alumni 5 or more years after graduation. Results below 60% response per frame are information only. Any PLO rated Disagree or Strongly Disagree by ≥30% of graduates triggers CQI curriculum review even when attainment benchmarks are MET.",
	sections: [
		{
			title: "1. Survey Information and Response Rate",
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
						{
							key: "header.targetGradBatches",
							label: "Batches Surveyed (Year Graduated)",
							readOnly: true,
							source: ALUMNI_SURVEY_SOURCE,
						},
						{ key: "header.surveyPeriod", label: "Survey Period" },
						{
							key: "header.surveyMode",
							label: "Mode of Administration",
							options: ["Online form", "Printed", "Phone / interview", "Mixed"],
						},
						{ key: "header.researchAlumniOfficer", label: "Prepared By" },
						{
							key: "header.totalGraduatesTargeted",
							label: "Total Graduates Targeted",
							readOnly: true,
							source: ALUMNI_SURVEY_SOURCE,
						},
						{
							key: "header.totalRespondents",
							label: "Total Respondents",
							readOnly: true,
							source: ALUMNI_SURVEY_SOURCE,
						},
						{
							key: "header.responseRatePct",
							label: "Overall Response Rate",
							format: "percent",
							readOnly: true,
							source: ALUMNI_REPORT_SOURCE,
						},
					],
				},
				{
					type: "table",
					table: {
						path: "responseRateRows",
						editable: true,
						title: "Response Rate by Respondent Frame",
						columns: [
							{
								key: "frameBatch",
								label: "Respondent Frame / Batch",
								readOnly: true,
							},
							{
								key: "eligible",
								label: "No. of Eligible Graduates Targeted",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{ key: "reached", label: "No. Reached / Contacted" },
							{
								key: "respondents",
								label: "No. of Respondents",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{
								key: "ratePct",
								label: "Response Rate",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "targetMet",
								label: "Target ≥60% Met?",
								format: "yesNo",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
						],
						filedColumns: [
							{ key: "frameBatch", label: "Respondent Frame / Batch" },
							{ key: "eligible", label: "No. of Eligible Graduates Targeted" },
							{ key: "reached", label: "No. Reached / Contacted" },
							{ key: "respondents", label: "No. of Respondents" },
							{ key: "ratePct", label: "Rate %", format: "percent" },
							{ key: "targetMet", label: "Target ≥60% Met?" },
						],
						emptyText: "No response-rate rows filed",
					},
				},
			],
		},
		{
			title: "2. Computation Guide",
			blocks: [
				{
					type: "table",
					table: {
						title: "Graduate Profile Indicator Formulas",
						columns: [
							{ key: "indicator", label: "Indicator", readOnly: true },
							{ key: "formula", label: "Formula", readOnly: true },
						],
						staticRows: [
							{
								indicator: "Employment Rate",
								formula:
									"(Employed + Self-employed + Entrepreneur) ÷ (Respondents − those in further studies only) × 100",
							},
							{
								indicator: "Job Relevance Rate",
								formula:
									"Yes — related ÷ employed respondents × 100; report Partially separately.",
							},
							{
								indicator: "Employed within 6 Months",
								formula:
									"Within 6 months ÷ respondents who have had a job × 100",
							},
							{
								indicator: "Related Employment within 6 Months",
								formula:
									"First job within 6 months AND first job related ÷ Frame A respondents × 100; benchmark ≥70%.",
							},
							{
								indicator: "Licensure Rate",
								formula:
									"Licensed ÷ respondents in board-exam programs, excluding Not applicable × 100",
							},
							{
								indicator: "Professional Advancement Rate",
								formula:
									"Yes — promoted / higher responsibility ÷ (Yes + No) × 100",
							},
							{
								indicator: "PLO and PEO ratings",
								formula:
									"% A+SA = (n₄ + n₅) ÷ N × 100; Mean = (5n₅ + 4n₄ + 3n₃ + 2n₂ + 1n₁) ÷ N. Pool PEO counts across items and batches; never average percentages.",
							},
						],
					},
				},
				{
					type: "table",
					table: {
						title: "Mean Range and Verbal Interpretation",
						columns: [
							{ key: "range", label: "Mean Range", readOnly: true },
							{
								key: "interpretation",
								label: "Verbal Interpretation",
								readOnly: true,
							},
							{ key: "meaning", label: "Meaning", readOnly: true },
						],
						staticRows: MEAN_INTERPRETATION_ROWS,
					},
				},
			],
		},
		{
			title: "3. Graduate Profile",
			blocks: [
				distributionBlock("1. Years Since Graduation", [
					"6 months to <1 year",
					"1–2 years",
					"3–4 years",
					"5 years or more",
					"TOTAL",
				]),
				distributionBlock("2. Current Employment Status", [
					"Employed",
					"Self-employed",
					"Entrepreneur / business owner",
					"Further studies",
					"Seeking employment",
					"Other",
					"TOTAL",
				]),
				distributionBlock("3. Time to First Job", [
					"Within 6 months",
					"7–12 months",
					"More than 1 year",
					"Not yet employed",
					"Not applicable",
					"TOTAL",
				]),
				distributionBlock("3a. First Job Related to Field of Study", [
					"Yes",
					"Partially",
					"No",
					"TOTAL",
				]),
				distributionBlock("4. Current Work Related to Field of Study", [
					"Yes",
					"Partially",
					"No",
					"TOTAL",
				]),
				distributionBlock("5. Professional Licensure", [
					"Licensed / registered",
					"Preparing for the board exam",
					"Not licensed",
					"Not applicable",
					"TOTAL",
				]),
				distributionBlock("6. Promoted / Higher Responsibilities", [
					"Yes",
					"No",
					"Not applicable",
					"TOTAL",
				]),
				distributionBlock("7. Professional Development After Graduation", [
					"Yes",
					"No",
					"TOTAL",
				]),
				distributionBlock("8. Further Studies", [
					"Graduate degree",
					"Certificate / short course",
					"None",
					"TOTAL",
				]),
				{
					type: "table",
					table: {
						path: "employmentIndicators",
						title: "Graduate Profile Indicators",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add indicator",
						columns: [
							{
								key: "indicator",
								label: "Indicator",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{ key: "respondents", label: "Respondents" },
							{
								key: "pct",
								label: "Frame A / Reported Rate",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "frameBPct",
								label: "Frame B — 5+ Years",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "previousPct",
								label: "Previous Survey",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{ key: "benchmark", label: "Benchmark" },
							{
								key: "aqauNotes",
								label: "AQAU Notes / Action",
								multiline: true,
							},
						],
						filedColumns: [
							{ key: "indicator", label: "Indicator" },
							{ key: "respondents", label: "Respondents" },
							{ key: "pct", label: "Frame A %", format: "percent" },
							{ key: "frameBPct", label: "Frame B %", format: "percent" },
							{ key: "previousPct", label: "Previous %", format: "percent" },
							{ key: "benchmark", label: "Benchmark" },
							{ key: "aqauNotes", label: "AQAU Notes / Action" },
						],
						emptyText: "No employment indicators filed",
					},
				},
			],
		},
		{
			title: "4. PLO Attainment as Perceived",
			blocks: [
				{
					type: "table",
					table: {
						path: "ploRows",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add PLO row",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "description",
								label: "PLO Statement",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{ key: "count5", label: "Strongly Agree (5)" },
							{ key: "count4", label: "Agree (4)" },
							{ key: "count3", label: "Neutral (3)" },
							{ key: "count2", label: "Disagree (2)" },
							{ key: "count1", label: "Strongly Disagree (1)" },
							{
								key: "n",
								label: "Valid Ratings (N)",
								tooltip: "Auto-computed sum of counts 1–5",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{
								key: "pctSufficient",
								label: "% Agree (4–5)",
								tooltip: "(4 + 5) ÷ N × 100",
								format: "percent",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{
								key: "pctInsufficient",
								label: "% Disagree (1–2, Flag ≥30%)",
								tooltip: "(1 + 2) ÷ N × 100 — flagged if ≥30%",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "alumniAvgRating",
								label: "Weighted Mean",
								tooltip: "Σ(rating × count) ÷ N",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{
								key: "interpretation",
								label: "Interpretation",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "targetMet",
								label: "Target Met?",
								format: "yesNo",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "cqiAction",
								label: "Status / CQI Action",
								multiline: true,
							},
						],
						filedColumns: [
							{ key: "ploCode", label: "PLO" },
							{ key: "description", label: "PLO Statement" },
							{ key: "count5", label: "5 SA" },
							{ key: "count4", label: "4 A" },
							{ key: "count3", label: "3 N" },
							{ key: "count2", label: "2 D" },
							{ key: "count1", label: "1 SD" },
							{ key: "n", label: "N" },
							{ key: "pctSufficient", label: "% A+SA", format: "percent" },
							{
								key: "pctInsufficient",
								label: "% D+SD (Flag ≥30%)",
								format: "percent",
							},
							{ key: "alumniAvgRating", label: "Mean" },
							{ key: "interpretation", label: "Interpretation" },
							{ key: "targetMet", label: "Target Met?", format: "yesNo" },
							{ key: "cqiAction", label: "Status / CQI Action" },
						],
						emptyText: "No PLO attainment filed",
					},
				},
				{
					type: "table",
					table: {
						path: "ploByYearsRows",
						editable: true,
						title: "PLO % A+SA by Years Since Graduation",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "under1YearPct",
								label: "6 mo–<1 year",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "oneToTwoYearsPct",
								label: "1–2 years",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "threeToFourYearsPct",
								label: "3–4 years",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "fivePlusYearsPct",
								label: "5+ years",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "allPct",
								label: "All",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{ key: "pattern", label: "Pattern", multiline: true },
						],
						emptyText: "No year-since-graduation pattern filed",
					},
				},
			],
		},
		{
			title: "4-A. Graduate Attributes",
			blocks: [
				{
					type: "table",
					table: {
						path: "gaRows",
						editable: true,
						columns: [
							{
								key: "gaCode",
								label: "GA",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{ key: "count5", label: "5 SA" },
							{ key: "count4", label: "4 A" },
							{ key: "count3", label: "3 N" },
							{ key: "count2", label: "2 D" },
							{ key: "count1", label: "1 SD" },
							{
								key: "n",
								label: "N",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{
								key: "pctAgreeStronglyAgree",
								label: "% A+SA",
								format: "percent",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{
								key: "pctDisagreeStronglyDisagree",
								label: "% D+SD (Flag ≥30%)",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "mean",
								label: "Mean",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{
								key: "interpretation",
								label: "Interpretation",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "targetMet",
								label: "Target ≥80% Met?",
								format: "yesNo",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "cqiAction",
								label: "Status / CQI Action",
								multiline: true,
							},
						],
						emptyText: "No Graduate Attribute attainment filed",
					},
				},
				{
					type: "table",
					table: {
						path: "gaByYearsRows",
						editable: true,
						title: "GA % A+SA by Years Since Graduation",
						columns: [
							{
								key: "gaCode",
								label: "GA",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "under1YearPct",
								label: "6 mo–<1 year",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "oneToTwoYearsPct",
								label: "1–2 years",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "threeToFourYearsPct",
								label: "3–4 years",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "fivePlusYearsPct",
								label: "5+ years",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "allPct",
								label: "All",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{ key: "pattern", label: "Pattern", multiline: true },
						],
						emptyText: "No Graduate Attribute pattern filed",
					},
				},
			],
		},
		{
			title: "5. PEO Attainment (Frame B)",
			description: "Frame B — alumni 5 or more years after graduation only.",
			blocks: [
				{
					type: "table",
					table: {
						path: "peoRows",
						columns: [
							{
								key: "item",
								label: "Item",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{ key: "count5", label: "5 SA" },
							{ key: "count4", label: "4 A" },
							{ key: "count3", label: "3 N" },
							{ key: "count2", label: "2 D" },
							{ key: "count1", label: "1 SD" },
							{
								key: "n",
								label: "N",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{
								key: "pctAgreeStronglyAgree",
								label: "% A+SA",
								format: "percent",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{
								key: "pctDisagreeStronglyDisagree",
								label: "% D+SD",
								format: "percent",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "mean",
								label: "Mean",
								readOnly: true,
								source: ALUMNI_SURVEY_SOURCE,
							},
							{
								key: "interpretation",
								label: "Interpretation",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{
								key: "targetMet",
								label: "Target Met?",
								format: "yesNo",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{ key: "remarks", label: "Remarks", multiline: true },
						],
						emptyText: "No PEO attainment filed",
					},
				},
				{
					type: "note",
					text: "Pooled PEO rows sum the counts of the PEO's items. The pooled % A+SA is the indirect PEO value carried to the PEO Attainment Report; the Frame B profile indicators supply direct PEO evidence.",
				},
			],
		},
		{
			title: "6. Open-Ended Summary (5 themes from F31 Part IV)",
			blocks: [
				{
					type: "table",
					table: {
						path: "openEnded.strengths",
						title: "1. Strengths of the Program",
						editable: true,
						addable: true,
						removable: true,
						columns: [
							{ key: "theme", label: "Recurring Theme" },
							{ key: "respondentCount", label: "No. of Respondents" },
							{
								key: "representativeResponse",
								label: "Representative Response (Do Not Identify Respondent)",
								multiline: true,
							},
						],
					},
				},
				{
					type: "table",
					table: {
						path: "openEnded.usefulCompetencies",
						title: "2. Most Useful Competencies (PLO Development)",
						editable: true,
						addable: true,
						removable: true,
						columns: [
							{ key: "theme", label: "Recurring Theme" },
							{ key: "respondentCount", label: "No. of Respondents" },
							{
								key: "representativeResponse",
								label: "Representative Response (Do Not Identify Respondent)",
								multiline: true,
							},
						],
					},
				},
				{
					type: "table",
					table: {
						path: "openEnded.areasForImprovement",
						title: "3. Areas for Improvement",
						editable: true,
						addable: true,
						removable: true,
						columns: [
							{ key: "theme", label: "Recurring Theme" },
							{ key: "respondentCount", label: "No. of Respondents" },
							{
								key: "representativeResponse",
								label: "Representative Response (Do Not Identify Respondent)",
								multiline: true,
							},
						],
					},
				},
				{
					type: "table",
					table: {
						path: "openEnded.emergingIndustryNeeds",
						title: "4. Emerging Industry Needs",
						editable: true,
						addable: true,
						removable: true,
						columns: [
							{ key: "theme", label: "Recurring Theme" },
							{ key: "respondentCount", label: "No. of Respondents" },
							{
								key: "representativeResponse",
								label: "Representative Response (Do Not Identify Respondent)",
								multiline: true,
							},
						],
					},
				},
				{
					type: "table",
					table: {
						path: "openEnded.peoDevelopment",
						title: "5. PEO Development — Competencies Needed Within 5 Years",
						editable: true,
						addable: true,
						removable: true,
						columns: [
							{ key: "theme", label: "Recurring Theme" },
							{ key: "respondentCount", label: "No. of Respondents" },
							{
								key: "representativeResponse",
								label: "Representative Response (Do Not Identify Respondent)",
								multiline: true,
							},
						],
					},
				},
			],
		},
		{
			title: "7. Findings, Recommendations, Use of Results",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "findings.validity",
							label:
								"1. Validity — Frame Response Rates, Information-Only Use, and Response-Rate Improvement Plan",
							multiline: true,
						},
						{
							key: "findings.keyFindings",
							label:
								"2. Key Findings — CQI Flags, Below-Target PLOs/PEOs, Year Patterns, and Previous-Survey Comparison",
							multiline: true,
						},
						{
							key: "findings.agreement",
							label:
								"3. Agreement with Direct PLO Attainment and Employer Feedback",
							multiline: true,
						},
					],
				},
				{
					type: "table",
					table: {
						path: "recommendations",
						title: "Recommendations",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add recommendation",
						columns: [
							{
								key: "ploPeoArea",
								label: "PLO / PEO / Area",
								readOnly: true,
								source: ALUMNI_REPORT_SOURCE,
							},
							{ key: "action", label: "Recommended Action", multiline: true },
							{ key: "basis", label: "Basis (Section of This Report)" },
							{ key: "personResponsible", label: "Person Responsible" },
							{ key: "targetDate", label: "Target Date", format: "date" },
							{
								key: "carriedTo",
								label: "Carried To",
								options: [
									"CQI Action Plan",
									"PEO Attainment Report",
									"PAC Agenda",
								],
							},
						],
						filedColumns: [
							{ key: "ploPeoArea", label: "PLO / PEO / Area" },
							{ key: "action", label: "Recommended Action" },
							{ key: "basis", label: "Basis (Section of This Report)" },
							{ key: "personResponsible", label: "Person Responsible" },
							{ key: "targetDate", label: "Target Date" },
							{ key: "carriedTo", label: "Carried to (☐F28 ☐F36 ☐PAC)" },
						],
						emptyText: "No recommendations filed",
					},
				},
			],
			signatures: [
				signature(
					"Prepared by (Research / Alumni Office)",
					"researchAlumniOffice",
				),
				signature("Analyzed by (Program Chair)", "programChair"),
				signature("Reviewed by (Dean)", "dean"),
				signature("Received by (AQAU)", "aqau"),
			],
		},
	],
};

// shortcut: partner and employer instruments need canonical PLO/GA/PEO and fixed-statement row seeding before data entry.
export const industryPartnerSurveyLayout: FormLayout = {
	title: "Industry / Internship Partner Survey",
	metadata: [
		{ label: "Phase", value: "CHECK" },
		{ label: "Evidence", value: "Indirect" },
		{ label: "Deadline", value: "End of each OJT batch; after exhibitions" },
		{ label: "Retention", value: "5 years" },
	],
	approval: "Coordinator receipt; no Dean or VPAA.",
	purpose:
		"Collect external, workplace-based evidence of how well the program's interns, as a group, demonstrated the PLOs during OJT / internship. One form per partner organization per batch; results feed the program gap analysis and annual program report.",
	sections: [
		{
			title: "Section A: Instructions",
			blocks: [
				{
					type: "table",
					table: {
						columns: [
							{ key: "number", label: "No.", readOnly: true },
							{ key: "instruction", label: "Instruction", readOnly: true },
						],
						staticRows: [
							{
								number: "1",
								instruction:
									"Complete one (1) form for your organization, covering all interns of the program you supervised this batch.",
							},
							{
								number: "2",
								instruction:
									"Rate only what you actually observed. If the interns had no opportunity to show an outcome in your workplace, check N/A — do not guess.",
							},
							{
								number: "3",
								instruction:
									"Check (✓) ONE box per item. Part IV (comments) is optional but very helpful.",
							},
							{
								number: "4",
								instruction:
									"Return the accomplished form to the program's OJT / Internship Coordinator at the end of the internship period.",
							},
						],
					},
				},
			],
		},
		{
			title: "Part I: Partner Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "part1.companyName",
							label: "Name of Partner Company / Institution",
						},
						{ key: "part1.address", label: "Address", multiline: true },
						{
							key: "part1.organizationType",
							label: "Type of Organization",
							options: [
								"Private company",
								"Government agency / LGU",
								"Hospital / health facility",
								"School / educational institution",
								"NGO / cooperative",
								"Bank / financial institution",
								"Hotel / tourism / hospitality",
								"Other",
							],
						},
						{ key: "part1.supervisor", label: "Name of Supervisor" },
						{ key: "part1.position", label: "Position / Designation" },
						{ key: "part1.department", label: "Department / Unit" },
						{
							key: "part1.internsSupervised",
							label: "No. of JMCFI Interns Supervised (Current and Past)",
							readOnly: true,
							source: "↪ F10",
						},
						{
							key: "part1.internsThisBatch",
							label: "No. of Interns from the Program This Batch",
							readOnly: true,
							source: "↪ F10",
						},
						{
							key: "part1.program",
							label: "Program of Interns",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{
							key: "part1.internshipPeriod",
							label: "Internship Period (From–To)",
							readOnly: true,
							source: "↪ F10",
						},
						{
							key: "part1.averageHours",
							label: "Average Hours Rendered per Intern",
							readOnly: true,
							source: "↪ F10",
						},
						{
							key: "part1.semesterSchoolYear",
							label: "Semester / School Year",
						},
						{
							key: "part1.dateAccomplished",
							label: "Date Accomplished",
							format: "date",
						},
					],
				},
			],
		},
		{
			title: "Part II: PLO Attainment",
			description:
				"Based on direct supervision, rate the extent to which the program's interns, as a group, demonstrated each outcome.",
			blocks: [
				{
					type: "table",
					table: {
						title: "Rating Scale",
						columns: [
							{ key: "rating", label: "Rating", readOnly: true },
							{ key: "scale", label: "Scale", readOnly: true },
							{ key: "description", label: "Description", readOnly: true },
						],
						staticRows: DEMONSTRATED_SCALE_ROWS,
					},
				},
				{
					type: "table",
					table: {
						path: "part2.ploRows",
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
								label: "The Interns…",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							...DEMONSTRATED_RATING_COLUMNS,
						],
						emptyText: "No canonical PLO survey rows seeded",
					},
				},
				{
					type: "note",
					text: "Program Office: insert each approved PLO reworded only as needed for workplace observation without changing meaning; add or delete rows to match the program's number of PLOs.",
				},
			],
		},
		{
			title: "Part III: Performance and Program Relevance (5 = Strongly Agree)",
			description:
				"Rate agreement: 5 Strongly Agree · 4 Agree · 3 Neutral · 2 Disagree · 1 Strongly Disagree.",
			blocks: [
				{
					type: "table",
					table: {
						title: "Performance and Program Relevance Statements",
						columns: [
							{ key: "number", label: "No.", readOnly: true },
							{ key: "statement", label: "Statement", readOnly: true },
						],
						staticRows: INDUSTRY_PERFORMANCE_STATEMENTS,
					},
				},
				{
					type: "table",
					table: {
						path: "part3.performanceRows",
						editable: true,
						columns: [
							{ key: "number", label: "No.", readOnly: true },
							{ key: "statement", label: "Statement", readOnly: true },
							...AGREEMENT_RATING_COLUMNS,
						],
						emptyText: "No performance statements seeded",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "part3.overallRating",
							label: "Overall Rating of the Interns' Performance",
							options: [
								"Outstanding",
								"Very Satisfactory",
								"Satisfactory",
								"Fair",
								"Poor",
							],
						},
					],
				},
			],
		},
		{
			title: "Part IV: Comments (optional)",
			description: "Optional.",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "part4.strengths",
							label: "1. Strengths — Interns' Most Notable Strengths",
							multiline: true,
						},
						{
							key: "part4.areasForImprovement",
							label:
								"2. Areas for Improvement — Competencies to Develop Further",
							multiline: true,
						},
						{
							key: "part4.curriculumFeedback",
							label:
								"3. Curriculum Feedback — Knowledge, Skills, or Competencies to Strengthen",
							multiline: true,
						},
						{
							key: "part4.emergingNeeds",
							label:
								"4. Emerging Needs — New Technologies, Practices, or Skills",
							multiline: true,
						},
						{
							key: "part4.otherComments",
							label:
								"5. Other Comments on Performance or the OJT / Internship Arrangement",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "Part V: Certification and Validation",
			blocks: [
				{
					type: "checklist",
					items: [
						{ key: "part5.formComplete", label: "Form complete" },
						{ key: "part5.encoded", label: "Encoded for consolidation" },
					],
				},
				{
					type: "note",
					text: "Partner Supervisor: signature over printed name, position, and date. Company / Institution seal if available. OJT Coordinator: signature over printed name and date received.",
				},
			],
			signatures: [
				signature(
					"Accomplished by (Partner Supervisor; position, date, company seal if available)",
					"partnerSupervisor",
				),
				signature(
					"Received by (OJT Coordinator; ☐Form complete ☐Encoded)",
					"ojtCoordinator",
				),
			],
		},
	],
};

export const employerValidationSurveyLayout: FormLayout = {
	title: "Employer PLO and PEO Validation Survey",
	metadata: [
		{ label: "Phase", value: "CHECK (Periodic)" },
		{ label: "Evidence", value: "Indirect" },
		{ label: "Deadline", value: "Annually" },
		{ label: "Retention", value: "5 years" },
	],
	approval: "Research / Alumni Office receipt; no Dean or VPAA.",
	purpose:
		"Obtain independent workplace-based validation of the PLOs, and of the PEOs for graduates five or more years after graduation, from employers and immediate supervisors. One form per employer per program; results feed the gap analysis, PEO attainment, alumni tracer comparison, and annual program report.",
	sections: [
		{
			title: "Section A: Instructions",
			blocks: [
				{
					type: "table",
					table: {
						columns: [
							{ key: "number", label: "No.", readOnly: true },
							{ key: "instruction", label: "Instruction", readOnly: true },
						],
						staticRows: [
							{
								number: "1",
								instruction:
									"Rate JMCFI graduates of the program named in Part I as a group, based on your direct supervision and observation of their work.",
							},
							{
								number: "2",
								instruction:
									"Rate only what you have observed. If you have had no opportunity to observe an outcome, check N/A — do not guess.",
							},
							{
								number: "3",
								instruction:
									"Answer Part III (PEOs) only if the graduates you supervise graduated five (5) or more years ago.",
							},
							{
								number: "4",
								instruction:
									"Check (✓) ONE box per item. Part V (comments) is optional but very helpful.",
							},
						],
					},
				},
			],
		},
		{
			title: "Part I: Employer Information",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "part1.program",
							label: "Program of the Graduates Being Rated",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{
							key: "part1.organizationName",
							label: "Name of Organization / Institution",
						},
						{ key: "part1.address", label: "Address", multiline: true },
						{ key: "part1.industry", label: "Industry / Nature of Business" },
						{
							key: "part1.respondentName",
							label: "Name of Respondent (Optional)",
						},
						{ key: "part1.position", label: "Position / Designation" },
						{
							key: "part1.graduatesSupervised",
							label:
								"No. of JMCFI Graduates of the Program Supervised (Current and Past)",
						},
						{
							key: "part1.positionsHeld",
							label: "Positions Held by the Graduates",
							multiline: true,
						},
						{
							key: "part1.sector",
							label: "Sector",
							options: [
								"Public / Government",
								"Private",
								"NGO / Cooperative",
								"Self-owned business",
								"Other",
							],
						},
						{
							key: "part1.lengthOfSupervision",
							label: "Length of Time Supervising JMCFI Graduates",
							options: [
								"Less than 1 year",
								"1–2 years",
								"3–5 years",
								"More than 5 years",
							],
						},
						{
							key: "part1.yearsSinceGraduation",
							label: "Years Since Graduation of the Graduates Rated",
							options: ["Less than 5 years", "5 years or more", "Both"],
						},
						{
							key: "part1.mode",
							label: "Mode",
							options: ["Online", "Printed", "Interview"],
						},
						{
							key: "part1.dateAccomplished",
							label: "Date Accomplished",
							format: "date",
						},
					],
				},
				{ type: "note", text: "Rating Scale for Parts II and III" },
				{
					type: "table",
					table: {
						columns: [
							{ key: "rating", label: "Rating", readOnly: true },
							{ key: "scale", label: "Scale", readOnly: true },
							{ key: "description", label: "Description", readOnly: true },
						],
						staticRows: DEMONSTRATED_SCALE_ROWS,
					},
				},
				{ type: "note", text: "Part II: Employer Assessment of PLOs" },
				{
					type: "table",
					table: {
						path: "part2.ploRows",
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
								label: "The Graduates…",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							...DEMONSTRATED_RATING_COLUMNS,
						],
						emptyText: "No canonical PLO survey rows seeded",
					},
				},
				{
					type: "note",
					text: "Program Office: insert each approved PLO reworded only as needed for employer observation; add or delete rows to match the program's PLOs.",
				},
				{
					type: "note",
					text: "Part II-A: Employer Assessment of Graduate Attributes",
				},
				{
					type: "table",
					table: {
						path: "part2a.gaRows",
						editable: true,
						columns: [
							{
								key: "gaCode",
								label: "GA",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "statement",
								label: "The Graduates…",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							...DEMONSTRATED_RATING_COLUMNS,
						],
						emptyText: "No canonical Graduate Attribute rows seeded",
					},
				},
				{ type: "note", text: "Part III: Employer Assessment of PEOs" },
				{
					type: "table",
					table: {
						path: "part3.peoRows",
						editable: true,
						columns: [
							{
								key: "peoCode",
								label: "PEO",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "peoTitle",
								label: "PEO Title",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{
								key: "statement",
								label: "The Graduates…",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							...DEMONSTRATED_RATING_COLUMNS,
						],
						emptyText: "No canonical PEO survey rows seeded",
					},
				},
				{
					type: "note",
					text: "Program Office: insert each approved PEO with its title; add or delete rows to match the program's PEOs.",
				},
				{
					type: "table",
					table: {
						title: "Survey Parts and Respondents",
						staticRows: [
							{ part: "II. PLOs", items: "PLO 1–10", who: "All" },
							{
								part: "II-A. Graduate Attributes",
								items: "GA 1–6",
								who: "All",
							},
							{
								part: "III. PEOs",
								items: "PEO 1–5",
								who: "Graduates 5+ years only",
							},
						],
						columns: [
							{ key: "part", label: "Part" },
							{ key: "items", label: "Items" },
							{ key: "who", label: "Who answers" },
						],
					},
				},
			],
		},
		{
			title: "Part IV: Satisfaction and Employability (5 = Strongly Agree)",
			description:
				"All respondents. Rate agreement: 5 Strongly Agree · 4 Agree · 3 Neutral · 2 Disagree · 1 Strongly Disagree.",
			blocks: [
				{
					type: "table",
					table: {
						title: "Satisfaction and Employability Statements",
						columns: [
							{ key: "number", label: "No.", readOnly: true },
							{ key: "statement", label: "Statement", readOnly: true },
						],
						staticRows: EMPLOYER_SATISFACTION_STATEMENTS,
					},
				},
				{
					type: "table",
					table: {
						path: "part4.satisfactionRows",
						editable: true,
						columns: [
							{ key: "number", label: "No.", readOnly: true },
							{ key: "statement", label: "Statement", readOnly: true },
							...AGREEMENT_RATING_COLUMNS,
						],
						emptyText: "No satisfaction statements seeded",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "part4.overallRating",
							label: "Overall Rating of JMCFI Graduates of This Program",
							options: [
								"Outstanding",
								"Very Satisfactory",
								"Satisfactory",
								"Fair",
								"Poor",
							],
						},
					],
				},
			],
		},
		{
			title: "Part V: Comments (optional)",
			description: "Optional.",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "part5.strengths",
							label:
								"1. Strengths — Most Notable Strengths of Program Graduates",
							multiline: true,
						},
						{
							key: "part5.areasForImprovement",
							label:
								"2. Areas for Improvement — Competencies or Skills to Develop Further",
							multiline: true,
						},
						{
							key: "part5.emergingIndustryNeeds",
							label:
								"3. Emerging Industry Needs — Knowledge, Technologies, or Competencies to Emphasize",
							multiline: true,
						},
						{
							key: "part5.longTermDevelopment",
							label:
								"4. Long-Term Development (PEOs) — Qualities Needed Within Five Years for Advancement",
							multiline: true,
						},
						{
							key: "part5.otherComments",
							label: "5. Other Comments or Recommendations",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "Part VI: Certification",
			blocks: [
				{
					type: "checklist",
					items: [
						{ key: "part6.formComplete", label: "Form complete" },
						{ key: "part6.encoded", label: "Encoded for consolidation" },
					],
				},
				{
					type: "note",
					text: "Employer / Supervisor: signature over printed name is optional; include position and date. Research / Alumni Office: signature over printed name and date received.",
				},
			],
			signatures: [
				signature("Accomplished by (Employer; signature optional)", "employer"),
				signature(
					"Received by (Research / Alumni Office; ☐Form complete ☐Encoded)",
					"researchAlumniOffice",
				),
			],
		},
	],
};

// shortcut: employer GA/PEO/satisfaction/theme sections are not in the periodic save schema yet; extend it before using them for entry.
export const employerSatisfactionSurveyLayout: FormLayout = {
	title: "Employer Satisfaction Survey Report (Consolidated F34)",
	metadata: [
		{ label: "Phase", value: "CHECK (Periodic)" },
		{ label: "Evidence", value: "Indirect" },
		{ label: "Deadline", value: "Within 4 weeks after survey closes" },
		{ label: "Retention", value: "Permanent" },
	],
	approval: 'Dean ("Noted by").',
	purpose:
		"Validate PLO attainment quality from the perspective of employers and industry partners by consolidating all Employer PLO and PEO Validation Survey responses for the program. Results feed the CQI Action Plan, gap analysis, PEO attainment, and annual program report.",
	sections: [
		{
			title: "Section A: Survey Administration",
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
							label: "Academic Year of Survey",
							readOnly: true,
							source: PROGRAM_SOURCE,
						},
						{ key: "header.industryLiaison", label: "Industry Liaison" },
						{ key: "header.surveyPeriod", label: "Survey Period" },
						{
							key: "header.employerOrgsSurveyed",
							label: "Employer Organizations Surveyed",
							readOnly: true,
							source: EMPLOYER_SURVEY_SOURCE,
						},
						{
							key: "header.totalResponses",
							label: "Employer Respondents",
							readOnly: true,
							source: EMPLOYER_SURVEY_SOURCE,
						},
						{
							key: "header.responseRatePct",
							label: "Response Rate",
							format: "percent",
							readOnly: true,
							source: EMPLOYER_REPORT_SOURCE,
						},
						{
							key: "header.minimumTenMet",
							label: "Minimum of 10 Employers Met?",
							format: "yesNo",
							readOnly: true,
							source: EMPLOYER_REPORT_SOURCE,
						},
						{
							key: "header.employersRatingFivePlusYears",
							label: "Employers Rating Graduates 5+ Years (PEO Part)",
							readOnly: true,
							source: EMPLOYER_SURVEY_SOURCE,
						},
						{ key: "header.previousSurveyAy", label: "Previous Survey AY" },
					],
				},
				{
					type: "note",
					text: "Response Rate = Employer Respondents ÷ Employer Organizations Surveyed × 100. If fewer than 10 employers responded or response is below 60%, results are information only and are not used in the gap analysis or PEO Attainment Report.",
				},
			],
		},
		{
			title: "Section B: Computation Guide",
			blocks: [
				{
					type: "table",
					table: {
						title: "Satisfaction and Trend Formulas",
						columns: [
							{ key: "item", label: "Item", readOnly: true },
							{ key: "formula", label: "Formula / Rule", readOnly: true },
						],
						staticRows: [
							{
								item: "PLO / PEO satisfaction",
								formula:
									"Satisfaction Rate = (n₅ + n₄) ÷ Valid N × 100; Mean = (5n₅ + 4n₄ + 3n₃ + 2n₂ + 1n₁) ÷ Valid N; Valid N excludes N/A.",
							},
							{
								item: "Satisfaction items",
								formula: "% Agree + Strongly Agree = (n₅ + n₄) ÷ N × 100",
							},
							{
								item: "Change",
								formula: "Current Rate − Previous Survey Rate",
							},
							{
								item: "Decline Flag",
								formula:
									"Any negative Change on a PLO or satisfaction item → dedicated CQI review, even if MET.",
							},
							{
								item: "CQI Review",
								formula:
									"Any PLO Satisfaction Rate below 70% → CQI Action Plan entry.",
							},
							{
								item: "Insufficient evidence",
								formula:
									"If N/A exceeds half of respondents for an item, note it in Remarks — the item has too little evidence to judge.",
							},
						],
					},
				},
				{
					type: "table",
					table: {
						title: "Mean-to-Scale Conversion",
						columns: [
							{ key: "range", label: "Mean Range", readOnly: true },
							{
								key: "demonstrated",
								label: "Demonstrated Scale (Parts II–III)",
								readOnly: true,
							},
							{
								key: "agreement",
								label: "Agreement Scale (Part IV)",
								readOnly: true,
							},
						],
						staticRows: [
							{
								range: "4.21–5.00",
								demonstrated: "Highly Demonstrated",
								agreement: "Strongly Agree",
							},
							{
								range: "3.41–4.20",
								demonstrated: "Demonstrated",
								agreement: "Agree",
							},
							{
								range: "2.61–3.40",
								demonstrated: "Moderately Demonstrated",
								agreement: "Neutral",
							},
							{
								range: "1.81–2.60",
								demonstrated: "Slightly Demonstrated",
								agreement: "Disagree",
							},
							{
								range: "1.00–1.80",
								demonstrated: "Not Demonstrated",
								agreement: "Strongly Disagree",
							},
						],
					},
				},
			],
		},
		{
			title: "Section C: Employer Profile",
			blocks: [
				{
					type: "table",
					table: {
						path: "employerProfiles",
						maxRows: 8,
						columns: [
							{ key: "number", label: "No.", readOnly: true },
							{
								key: "organizationName",
								label: "Employer / Organization Name",
								readOnly: true,
								source: EMPLOYER_SURVEY_SOURCE,
							},
							{
								key: "industrySector",
								label: "Industry / Nature of Business",
								readOnly: true,
								source: EMPLOYER_SURVEY_SOURCE,
							},
							{
								key: "sector",
								label: "Sector (Pub / Pvt / NGO / Other)",
								readOnly: true,
								source: EMPLOYER_SURVEY_SOURCE,
							},
							{
								key: "graduatesEmployed",
								label: "No. of Program Graduates Employed",
								readOnly: true,
								source: EMPLOYER_SURVEY_SOURCE,
							},
							{
								key: "lengthOfSupervision",
								label: "Length of Supervision",
								readOnly: true,
								source: EMPLOYER_SURVEY_SOURCE,
							},
							{
								key: "yearsSinceGraduation",
								label: "Years Since Grad (<5 / 5+ / Both)",
								readOnly: true,
								source: EMPLOYER_SURVEY_SOURCE,
							},
						],
						emptyText: "No employer profiles filed",
					},
				},
			],
		},
		{
			title: "Section D: PLO Ratings · D-1: GA Ratings · E: PEO Ratings",
			blocks: [
				{
					type: "table",
					table: {
						path: "ploRows",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add PLO row",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								source: PROGRAM_SOURCE,
							},
							{
								key: "competency",
								label: "PLO Statement",
								source: PROGRAM_SOURCE,
							},
							{ key: "count5", label: "Highly Demonstrated (5)" },
							{ key: "count4", label: "Demonstrated (4)" },
							{ key: "count3", label: "Moderately Demonstrated (3)" },
							{ key: "count2", label: "Slightly Demonstrated (2)" },
							{ key: "count1", label: "Not Demonstrated (1)" },
							{ key: "countNa", label: "Not Applicable" },
							{
								key: "validN",
								label: "Valid Ratings (N)",
								tooltip: "Total ratings excluding N/A",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "avgRating",
								label: "Weighted Mean",
								tooltip: "Σ(rating × count) ÷ N",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "pctSatisfactory",
								label: "Satisfaction Rate (4–5)",
								tooltip: "(4 + 5) ÷ N × 100",
								format: "percent",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "previousPct",
								label: "Previous Survey",
								format: "percent",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "changePp",
								label: "Change (percentage pts)",
								tooltip: "Current Satisfaction Rate minus Previous Survey Rate",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "benchmarkStatus",
								label: "Benchmark Status (≥70%)",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "programFlag",
								label: "Program Flag / CQI Action Required?",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
						],
						filedColumns: [
							{ key: "ploCode", label: "Item" },
							{ key: "competency", label: "PLO Statement" },
							{ key: "count5", label: "5" },
							{ key: "count4", label: "4" },
							{ key: "count3", label: "3" },
							{ key: "count2", label: "2" },
							{ key: "count1", label: "1" },
							{ key: "countNa", label: "N/A" },
							{ key: "validN", label: "Valid N" },
							{ key: "avgRating", label: "Mean" },
							{
								key: "pctSatisfactory",
								label: "Rate 4–5 %",
								format: "percent",
							},
							{ key: "previousPct", label: "Previous %", format: "percent" },
							{ key: "changePp", label: "Change (pp)" },
							{ key: "benchmarkStatus", label: "Benchmark Status" },
							{
								key: "programFlag",
								label: "Program Flag / CQI Action Required?",
							},
						],
						emptyText: "No PLO ratings filed",
					},
				},
				{ type: "note", text: "Section D-1: Graduate Attribute Ratings" },
				{
					type: "table",
					table: {
						path: "gaRows",
						editable: true,
						columns: [
							{
								key: "gaCode",
								label: "GA",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{ key: "count5", label: "5" },
							{ key: "count4", label: "4" },
							{ key: "count3", label: "3" },
							{ key: "count2", label: "2" },
							{ key: "count1", label: "1" },
							{ key: "countNa", label: "N/A" },
							{
								key: "validN",
								label: "Valid N",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "mean",
								label: "Mean",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "satisfactionPct",
								label: "Satisfaction Rate (4–5)",
								format: "percent",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "previousPct",
								label: "Previous Survey",
								format: "percent",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "changePp",
								label: "Change (pp)",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "benchmarkStatus",
								label: "Benchmark Status (≥80%)",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "programFlag",
								label: "Program Flag / CQI Action Required?",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
						],
						emptyText: "No Graduate Attribute ratings filed",
					},
				},
				{ type: "note", text: "Section E: PEO Validation Ratings" },
				{
					type: "table",
					table: {
						path: "peoRows",
						columns: [
							{
								key: "peoCode",
								label: "PEO",
								readOnly: true,
								source: PROGRAM_SOURCE,
							},
							{ key: "count5", label: "5" },
							{ key: "count4", label: "4" },
							{ key: "count3", label: "3" },
							{ key: "count2", label: "2" },
							{ key: "count1", label: "1" },
							{ key: "countNa", label: "N/A" },
							{
								key: "validN",
								label: "Valid N",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "mean",
								label: "Mean",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "satisfactionPct",
								label: "Satisfaction Rate (4–5)",
								format: "percent",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "previousPct",
								label: "Previous Survey",
								format: "percent",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "changePp",
								label: "Change (pp)",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "benchmarkStatus",
								label: "Benchmark Status (≥70%)",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "programFlag",
								label: "Program Flag / CQI Action Required?",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
						],
						emptyText: "No PEO ratings filed",
					},
				},
			],
		},
		{
			title: "Section F: Overall Satisfaction (F34 Part IV)",
			blocks: [
				{
					type: "table",
					table: {
						title: "Satisfaction and Employability Statements",
						columns: [
							{ key: "number", label: "No.", readOnly: true },
							{ key: "statement", label: "Statement", readOnly: true },
						],
						staticRows: EMPLOYER_SATISFACTION_STATEMENTS,
					},
				},
				{
					type: "table",
					table: {
						path: "satisfactionRows",
						editable: true,
						columns: [
							{ key: "number", label: "No.", readOnly: true },
							{
								key: "statement",
								label: "Statement",
								readOnly: true,
								source: EMPLOYER_SURVEY_SOURCE,
							},
							{ key: "count5", label: "5" },
							{ key: "count4", label: "4" },
							{ key: "count3", label: "3" },
							{ key: "count2", label: "2" },
							{ key: "count1", label: "1" },
							{
								key: "n",
								label: "N",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "pctAgreeStronglyAgree",
								label: "% A+SA",
								format: "percent",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "mean",
								label: "Mean",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "previousPct",
								label: "Previous Survey",
								format: "percent",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "changePp",
								label: "Change (pp)",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "declineFlag",
								label: "Decline Flag",
								format: "yesNo",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
						],
						filedColumns: [
							{ key: "number", label: "No." },
							{ key: "statement", label: "Statement (items 1–7)" },
							{ key: "count5", label: "5" },
							{ key: "count4", label: "4" },
							{ key: "count3", label: "3" },
							{ key: "count2", label: "2" },
							{ key: "count1", label: "1" },
							{ key: "n", label: "N" },
							{
								key: "pctAgreeStronglyAgree",
								label: "% A+SA",
								format: "percent",
							},
							{ key: "mean", label: "Mean" },
							{ key: "previousPct", label: "Previous %", format: "percent" },
							{ key: "changePp", label: "Change (pp)" },
							{ key: "declineFlag", label: "Decline Flag" },
						],
						emptyText: "No satisfaction ratings filed",
					},
				},
				{
					type: "table",
					table: {
						path: "overallRatingRows",
						title: "Overall Rating of Graduates",
						columns: [
							{ key: "measure", label: "Overall Rating", readOnly: true },
							{ key: "outstanding", label: "Outstanding", readOnly: true },
							{
								key: "verySatisfactory",
								label: "Very Sat.",
								readOnly: true,
							},
							{ key: "satisfactory", label: "Satisfactory", readOnly: true },
							{ key: "fair", label: "Fair", readOnly: true },
							{ key: "poor", label: "Poor", readOnly: true },
						],
						emptyText: "No overall-rating distribution filed",
					},
				},
			],
		},
		{
			title: "Section G: Employer Recommendations (5 themes)",
			blocks: [
				{
					type: "table",
					table: {
						path: "recommendations.strengths",
						title: "1. Strengths of Program Graduates",
						editable: true,
						addable: true,
						removable: true,
						columns: [
							{ key: "theme", label: "Recurring Theme" },
							{ key: "employerCount", label: "No. of Employers" },
							{
								key: "representativeComment",
								label: "Representative Comment (Do Not Identify Employer)",
								multiline: true,
							},
						],
					},
				},
				{
					type: "table",
					table: {
						path: "recommendations.competenciesToDevelop",
						title: "2. Competencies to Develop Further",
						editable: true,
						addable: true,
						removable: true,
						columns: [
							{ key: "theme", label: "Recurring Theme" },
							{ key: "employerCount", label: "No. of Employers" },
							{
								key: "representativeComment",
								label: "Representative Comment (Do Not Identify Employer)",
								multiline: true,
							},
						],
					},
				},
				{
					type: "table",
					table: {
						path: "recommendations.emergingIndustryNeeds",
						title: "3. Emerging Industry Needs for the Curriculum",
						editable: true,
						addable: true,
						removable: true,
						columns: [
							{ key: "theme", label: "Recurring Theme" },
							{ key: "employerCount", label: "No. of Employers" },
							{
								key: "representativeComment",
								label: "Representative Comment (Do Not Identify Employer)",
								multiline: true,
							},
						],
					},
				},
				{
					type: "table",
					table: {
						path: "recommendations.longTermDevelopment",
						title: "4. Long-Term (PEO) Development Valued for Advancement",
						editable: true,
						addable: true,
						removable: true,
						columns: [
							{ key: "theme", label: "Recurring Theme" },
							{ key: "employerCount", label: "No. of Employers" },
							{
								key: "representativeComment",
								label: "Representative Comment (Do Not Identify Employer)",
								multiline: true,
							},
						],
					},
				},
				{
					type: "table",
					table: {
						path: "recommendations.otherComments",
						title: "5. Other Comments",
						editable: true,
						addable: true,
						removable: true,
						columns: [
							{ key: "theme", label: "Recurring Theme" },
							{ key: "employerCount", label: "No. of Employers" },
							{
								key: "representativeComment",
								label: "Representative Comment (Do Not Identify Employer)",
								multiline: true,
							},
						],
					},
				},
			],
		},
		{
			title: "Section H: Findings and CQI Actions",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "findings.belowBenchmarkAndDeclines",
							label:
								"1. PLOs Below 70% and Items with a Decline Flag vs. Previous Survey",
							multiline: true,
						},
						{
							key: "findings.agreement",
							label:
								"2. Agreement with Direct PLO Attainment, Graduate Perceptions, and Internship Partner Ratings",
							multiline: true,
						},
					],
				},
				{
					type: "table",
					table: {
						path: "cqiActions",
						title: "CQI Actions",
						editable: true,
						addable: true,
						removable: true,
						maxRows: 4,
						addLabel: "Add CQI action",
						columns: [
							{
								key: "ploPeoItem",
								label: "PLO / PEO / Item",
								readOnly: true,
								source: EMPLOYER_REPORT_SOURCE,
							},
							{
								key: "finding",
								label: "Finding (Rate, Change)",
								multiline: true,
							},
							{
								key: "action",
								label: "Action / Intervention",
								multiline: true,
							},
							{ key: "personResponsible", label: "Person Responsible" },
							{ key: "targetDate", label: "Target Date", format: "date" },
							{
								key: "trigger",
								label: "Trigger",
								options: [
									"Below 70% → CQI Action Plan",
									"Decline → CQI Review",
								],
							},
						],
						filedColumns: [
							{ key: "ploPeoItem", label: "PLO / PEO / Item" },
							{ key: "finding", label: "Finding (Rate, Change)" },
							{ key: "action", label: "Action / Intervention" },
							{ key: "personResponsible", label: "Person Responsible" },
							{ key: "targetDate", label: "Target Date" },
							{ key: "trigger", label: "Trigger (☐Below 70% ☐Decline)" },
						],
						emptyText: "No CQI actions filed",
					},
				},
			],
			signatures: [
				signature("Prepared by (Industry Liaison)", "industryLiaison"),
				signature("Received by (Program Chair)", "programChair"),
				signature("Noted by (Dean)", "dean"),
			],
		},
	],
};
