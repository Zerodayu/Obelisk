import type { FormLayout } from "../types";

// NOTE: supporting codes have no F01–F41 xref entry — formats authored to the
// backend storage schemas (header/criteria/rows) in the manual's section style.

// NOTE: stored criteria stay snake_case codes; coverage.ts maps them to labels.
export const peerObservationLayout: FormLayout = {
	title: "Peer Observation Record",
	metadata: [
		{ label: "Phase", value: "CHECK" },
		{ label: "Evidence", value: "Direct (Teaching Observation)" },
	],
	approval: "Program Chair receipt.",
	purpose:
		"Structured peer review of teaching practice across 7 fixed criteria, with strengths, improvement areas, and CQI implications.",
	sections: [
		{
			title: "1. Observation Details",
			fields: [
				{ key: "header.facultyObserved", label: "Faculty Observed" },
				{ key: "header.observer", label: "Observer" },
				{ key: "header.course", label: "Course" },
				{ key: "header.sectionYear", label: "Section / Year" },
				{ key: "header.semesterAyu", label: "Semester / AY" },
				{
					key: "header.observationDate",
					label: "Observation Date",
					format: "date",
				},
				{ key: "header.timeStart", label: "Time Start" },
				{ key: "header.timeEnd", label: "Time End" },
				{
					key: "header.studentCountPresent",
					label: "Students Present",
					format: "integer",
				},
			],
		},
		{
			title: "2. Criteria Assessment",
			fields: [
				{
					key: "criteria.obeSyllabusAlignment",
					label: "OBE Syllabus Alignment",
					options: ["Fully Aligned", "Partially Aligned", "Not Aligned"],
				},
				{
					key: "criteria.bloomsLevel",
					label: "Bloom's Taxonomy Level",
					options: ["Appropriate", "Below Expected", "Above Expected"],
				},
				{
					key: "criteria.cloAssessmentMapping",
					label: "CLO–Assessment Mapping",
					options: ["Clearly Evident", "Partially Evident", "Not Evident"],
				},
				{
					key: "criteria.rubricUse",
					label: "Rubric Use",
					options: ["Used & Aligned", "Used, Not Aligned", "No Rubric Used"],
				},
				{
					key: "criteria.formativeFeedback",
					label: "Formative Feedback",
					options: [
						"Specific & CLO-Referenced",
						"General Only",
						"Not Observed",
					],
				},
				{
					key: "criteria.activeExperientialLearning",
					label: "Active / Experiential Learning",
					options: ["Yes", "Partially", "No"],
				},
				{
					key: "criteria.studentEngagement",
					label: "Student Engagement",
					options: ["High", "Moderate", "Low"],
				},
			],
		},
		{
			title: "3. Observation Notes",
			fields: [
				{ key: "strengths", label: "Strengths", multiline: true },
				{
					key: "areasForImprovement",
					label: "Areas for Improvement",
					multiline: true,
				},
				{
					key: "cqiImplications",
					label: "CQI Implications",
					multiline: true,
				},
			],
		},
		{
			title: "4. Sign-off",
			signatures: [
				{ role: "Observer", nameKey: "header.observer" },
				{ role: "Faculty Observed", nameKey: "header.facultyObserved" },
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

export const targetSettingMatrixLayout: FormLayout = {
	title: "Target Setting Matrix",
	metadata: [
		{ label: "Phase", value: "PLAN" },
		{ label: "Evidence", value: "Planning" },
	],
	approval: "Received by AQAU.",
	purpose:
		"Per-PLO and priority-course CLO attainment targets by year level, against the ≥70% hard floor.",
	sections: [
		{
			title: "1. Program Identification",
			fields: [
				{ key: "header.program", label: "Program" },
				{ key: "header.programChair", label: "Program Chair" },
				{ key: "header.academicYear", label: "Academic Year" },
				{
					key: "header.priorYearProgramPloAvg",
					label: "Prior-Year Program PLO Average",
					format: "percent",
				},
				{
					key: "header.priorYearY4PloAttainment",
					label: "Prior-Year Y4 PLO Attainment",
					format: "percent",
				},
				{
					key: "header.pacReviewDate",
					label: "PAC Review Date",
					format: "date",
				},
			],
		},
		{
			title: "2. Per-PLO Targets",
			tables: [
				{
					path: "ploRows",
					columns: [
						{ key: "ploCode", label: "PLO" },
						{ key: "statement", label: "PLO Statement", multiline: true },
						{ key: "y1TargetPct", label: "Y1 Target", format: "percent" },
						{ key: "y2TargetPct", label: "Y2 Target", format: "percent" },
						{ key: "y3TargetPct", label: "Y3 Target", format: "percent" },
						{ key: "y4TargetPct", label: "Y4 Target", format: "percent" },
						{ key: "rationale", label: "Rationale", multiline: true },
					],
				},
			],
		},
		{
			title: "3. Priority Course CLO Targets",
			tables: [
				{
					path: "courseRows",
					columns: [
						{ key: "courseCode", label: "Course Code" },
						{ key: "courseTitle", label: "Course Title" },
						{ key: "cloCode", label: "CLO" },
						{ key: "y1TargetPct", label: "Y1 Target", format: "percent" },
						{ key: "y2TargetPct", label: "Y2 Target", format: "percent" },
						{ key: "y3TargetPct", label: "Y3 Target", format: "percent" },
						{ key: "y4TargetPct", label: "Y4 Target", format: "percent" },
						{ key: "notes", label: "Notes", multiline: true },
					],
				},
			],
		},
		{
			title: "4. Program PLO Average (all PLO rows)",
			fields: [
				{ key: "programPloAvg.y1", label: "Y1", format: "percent" },
				{ key: "programPloAvg.y2", label: "Y2", format: "percent" },
				{ key: "programPloAvg.y3", label: "Y3", format: "percent" },
				{ key: "programPloAvg.y4", label: "Y4", format: "percent" },
			],
		},
		{
			title: "5. Sign-off",
			signatures: [
				{
					role: "Prepared by (Program Chair)",
					nameKey: "header.programChair",
				},
				{
					role: "Received by (AQAU)",
					nameKey: "signatures.aqau.name",
					designationKey: "signatures.aqau.designation",
					dateKey: "signatures.aqau.date",
				},
			],
		},
	],
};

export const assessmentBudgetLayout: FormLayout = {
	title: "Assessment Budget",
	metadata: [
		{ label: "Phase", value: "PLAN" },
		{ label: "Evidence", value: "Planning" },
	],
	approval: "VPAA approval (copy to AQAU).",
	purpose:
		"Assessment-related expenditures tracked across PDCA phases, estimated versus approved.",
	sections: [
		{
			title: "1. Program and Reporting Period",
			fields: [
				{ key: "header.program", label: "Program" },
				{ key: "header.dean", label: "Dean" },
				{ key: "header.academicYear", label: "Academic Year" },
				{
					key: "header.totalBudgetRequested",
					label: "Total Budget Requested",
					format: "decimal",
				},
				{
					key: "header.dateDeanApproved",
					label: "Date Dean Approved",
					format: "date",
				},
				{
					key: "header.dateVpaaApproved",
					label: "Date VPAA Approved",
					format: "date",
				},
				{ key: "header.vpaaName", label: "VPAA Name" },
			],
		},
		{
			title: "2. Budget Line Items",
			tables: [
				{
					path: "lineItems",
					columns: [
						{
							key: "phase",
							label: "PDCA Phase",
							options: ["Plan", "Do", "Check", "Act"],
						},
						{ key: "name", label: "Item Name", multiline: true },
						{
							key: "estimatedCost",
							label: "Estimated Cost",
							format: "decimal",
						},
						{ key: "approvedCost", label: "Approved Cost", format: "decimal" },
						{
							key: "source",
							label: "Funding Source",
							options: ["AQAU", "Dean", "VPAA"],
						},
						{ key: "notes", label: "Notes", multiline: true },
					],
				},
			],
		},
		{
			title: "3. Totals",
			fields: [
				{
					key: "totals.estimatedTotal",
					label: "Estimated Total",
					format: "decimal",
				},
				{
					key: "totals.approvedTotal",
					label: "Approved Total",
					format: "decimal",
				},
			],
		},
		{
			title: "4. Sign-off",
			signatures: [
				{ role: "Prepared by (Dean)", nameKey: "header.dean" },
				{
					role: "Approved by (VPAA)",
					nameKey: "signatures.vpaa.name",
					designationKey: "signatures.vpaa.designation",
					dateKey: "signatures.vpaa.date",
				},
			],
		},
	],
};

export const resourceMonitoringLayout: FormLayout = {
	title: "Resource Monitoring",
	metadata: [
		{ label: "Phase", value: "DO" },
		{ label: "Evidence", value: "Implementation" },
	],
	approval: "Received by VPAA.",
	purpose:
		"Monitors acquisition and implementation of resources (equipment, materials, facilities) and CQI actions.",
	sections: [
		{
			title: "1. Program and Reporting Period",
			fields: [
				{ key: "header.program", label: "Program" },
				{ key: "header.dean", label: "Dean" },
				{ key: "header.academicYear", label: "Academic Year" },
				{ key: "header.reportCovers", label: "Report Covers" },
				{
					key: "header.dateSubmitted",
					label: "Date Submitted",
					format: "date",
				},
			],
		},
		{
			title: "2. Resource Acquisition",
			tables: [
				{
					path: "resourceItems",
					columns: [
						{ key: "name", label: "Resource Item", multiline: true },
						{
							key: "phase",
							label: "PDCA Phase",
							options: ["Plan", "Do", "Check", "Act"],
						},
						{
							key: "acquisitionStatus",
							label: "Acquisition Status",
							options: ["Acquired", "Pending", "Not Acquired", "N/A"],
						},
						{ key: "remarks", label: "Remarks", multiline: true },
					],
				},
			],
		},
		{
			title: "3. CQI Action Implementation",
			tables: [
				{
					path: "cqiImplementRows",
					columns: [
						{
							key: "interventionDescription",
							label: "Intervention",
							multiline: true,
						},
						{
							key: "implementationStatus",
							label: "Implementation Status",
							options: ["Fully", "Partially", "Not Yet"],
						},
						{ key: "evidenceNotes", label: "Evidence Notes", multiline: true },
					],
				},
			],
		},
		{
			title: "4. Sign-off",
			signatures: [
				{ role: "Prepared by (Dean)", nameKey: "header.dean" },
				{
					role: "Received by (VPAA)",
					nameKey: "signatures.vpaa.name",
					designationKey: "signatures.vpaa.designation",
					dateKey: "signatures.vpaa.date",
				},
			],
		},
	],
};

export const exhibitionFeedbackLayout: FormLayout = {
	title: "Portfolio Exhibition Feedback",
	metadata: [
		{ label: "Phase", value: "CHECK" },
		{ label: "Evidence", value: "Direct (Industry Feedback)" },
	],
	approval: "Program Chair receipt.",
	purpose:
		"Industry guest feedback and PLO ratings from portfolio exhibition events.",
	sections: [
		{
			title: "1. Exhibition Information",
			fields: [
				{ key: "header.exhibitionTitle", label: "Exhibition Title" },
				{
					key: "header.exhibitionDate",
					label: "Exhibition Date",
					format: "date",
				},
				{ key: "header.venueMode", label: "Venue / Mode" },
				{ key: "header.program", label: "Program" },
				{
					key: "header.studentExhibitorsCount",
					label: "Student Exhibitors",
					format: "integer",
				},
				{
					key: "header.guestsCount",
					label: "Guests Count",
					format: "integer",
				},
			],
		},
		{
			title: "2. Industry Guests and PLO Ratings",
			tables: [
				{
					path: "guests",
					columns: [
						{ key: "guestName", label: "Guest Name" },
						{ key: "guestAffiliation", label: "Affiliation" },
						{ key: "emailContact", label: "Email" },
						{ key: "ploRatings", label: "PLO Ratings (0–10)" },
						{
							key: "overallComments",
							label: "Overall Comments",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "3. Qualitative Feedback",
			fields: [
				{
					key: "qualitativeFeedback",
					label: "Qualitative Feedback",
					multiline: true,
				},
			],
		},
		{
			title: "4. Sign-off",
			signatures: [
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

export const stakeholderConsultationLayout: FormLayout = {
	title: "Stakeholder Consultation Records",
	metadata: [
		{ label: "Phase", value: "CHECK" },
		{ label: "Evidence", value: "Indirect (Stakeholder Input)" },
	],
	approval: "Program Chair receipt.",
	purpose:
		"Records input from industry partners, parents, and community stakeholders on program outcomes, linked to PLO improvement actions.",
	sections: [
		{
			title: "1. Consultation Details",
			fields: [
				{ key: "consultationDate", label: "Consultation Date", format: "date" },
				{
					key: "stakeholderGroup",
					label: "Stakeholder Group",
					options: ["Industry", "Employer", "Parent", "Alumni", "Community"],
				},
				{ key: "stakeholderName", label: "Stakeholder Name" },
				{ key: "organization", label: "Organization" },
				{ key: "program", label: "Program" },
				{ key: "preparedBy", label: "Prepared By" },
			],
		},
		{
			title: "2. Findings and Recommendations",
			fields: [
				{ key: "topicsDiscussed", label: "Topics Discussed", multiline: true },
				{ key: "findings", label: "Findings", multiline: true },
				{
					key: "recommendations",
					label: "Recommendations",
					multiline: true,
				},
				{
					key: "linkedPloActions",
					label: "Linked PLO Improvement Actions",
					multiline: true,
				},
			],
		},
		{
			title: "3. Sign-off",
			signatures: [
				{ role: "Prepared by", nameKey: "preparedBy" },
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
