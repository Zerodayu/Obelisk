import type { FormLayout, SignatureSlot } from "../types";

const PAC_VALIDATION_SIGNATURES: SignatureSlot[] = [
	{
		role: "Prepared by (Program Chair)",
		nameKey: "signatures.programChair.name",
		designationKey: "signatures.programChair.designation",
		dateKey: "signatures.programChair.date",
	},
	{
		role: "Validated by (PAC Chair)",
		nameKey: "signatures.pacChair.name",
		designationKey: "signatures.pacChair.designation",
		dateKey: "signatures.pacChair.date",
	},
	{
		role: "Received by (AQAU)",
		nameKey: "signatures.aqau.name",
		designationKey: "signatures.aqau.designation",
		dateKey: "signatures.aqau.date",
	},
];

// NOTE: Existing payload paths stay intact; manual-only fields use nested camelCase keys.
// NOTE: Read-only source columns expect canonical records to be populated before editing.
// shortcut: flat calendar events and nested matrix cells cannot be split or pivoted by the descriptor API; keep grouping and nested rendering until section-scoped payloads land.
export const programOutcomesMatrixLayout: FormLayout = {
	title: "VMG-to-GAs, PEOs, PLOs Mapping Matrix",
	metadata: [
		{ label: "Phase", value: "PLAN" },
		{ label: "Evidence", value: "Design / Alignment" },
		{
			label: "Deadline",
			value:
				"Before each AY (to AQAU) and after any VMG, GA, PEO or PLO revision",
		},
		{ label: "Retention", value: "Permanent" },
	],
	approval:
		"PAC Chair validation. The Dean is in the route but has no signature slot. Does not go to VPAA.",
	purpose:
		"Show how each PEO and PLO traces back to the JMCFI Vision, Mission and Goals (VMG) and to the institutional Graduate Attributes (GAs). The filed matrix is the reference for the PLO-to-PEO Mapping Matrix and the CLO-PLO Curriculum Map with I-P-D Level Designations.",
	sections: [
		{
			title: "Section A: Program Identification",
			blocks: [
				{
					type: "fields",
					fields: [
						{ key: "header.programTitle", label: "Program Title" },
						{ key: "header.academicYear", label: "Academic Year" },
						{ key: "header.departmentChair", label: "Department Chair" },
						{
							key: "header.reviewDate",
							label: "Review Date",
							format: "date",
						},
						{
							key: "header.curriculumCommitteeChair",
							label: "Curriculum Committee Chair",
						},
						{ key: "header.revisionNumber", label: "Revision Number" },
						{
							key: "header.dateFiledWithAqau",
							label: "Date Filed with AQAU",
							format: "date",
						},
					],
				},
			],
		},
		{
			title: "Section B: Institutional VMG and Graduate Attributes",
			description:
				"Copy each statement exactly as approved by the Board of Trustees. Add or delete GA rows to match the approved GAs, and use the same GA codes in Sections C and D.",
			blocks: [
				{
					type: "table",
					table: {
						path: "institutionalStatements",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add graduate attribute",
						columns: [
							{ key: "element", label: "Element" },
							{
								key: "statement",
								label: "Approved Statement",
								multiline: true,
							},
						],
						emptyText: "No institutional statements recorded",
					},
				},
			],
		},
		{
			title: "Section B-1: Department Statements",
			description:
				"Codes: DV (Department Vision), DM (Department Mission), DO1, DO2… (Department Goals or Objectives). Place a check under each supported element. If no department statements exist, write “Not applicable” and proceed to Section C.",
			blocks: [
				{
					type: "table",
					table: {
						path: "departmentAlignmentRows",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add department statement",
						columns: [
							{ key: "code", label: "Code" },
							{
								key: "statement",
								label: "Department Statement",
								multiline: true,
							},
							{
								key: "p",
								label: "Mission: P",
								tooltip: "Institutional Philosophy alignment",
								format: "yesNo",
							},
							{
								key: "v",
								label: "Vision (V)",
								tooltip: "Institutional Vision alignment",
								format: "yesNo",
							},
							{
								key: "m",
								label: "Mission (M)",
								tooltip: "Institutional Mission alignment",
								format: "yesNo",
							},
							{
								key: "g",
								label: "Goals (G)",
								tooltip: "Institutional Goals alignment",
								format: "yesNo",
							},
							{
								key: "cv",
								label: "Core Values (CV)",
								tooltip: "JMCFI Core Values alignment",
								format: "yesNo",
							},
							{
								key: "ga1",
								label: "GA1",
								tooltip: "Graduate Attribute 1: Professional Competence",
								format: "yesNo",
							},
							{
								key: "ga2",
								label: "GA2",
								tooltip: "Graduate Attribute 2: Critical & Innovative Thinking",
								format: "yesNo",
							},
							{
								key: "ga3",
								label: "GA3",
								tooltip: "Graduate Attribute 3: Effective Communication",
								format: "yesNo",
							},
							{
								key: "ga4",
								label: "GA4",
								tooltip: "Graduate Attribute 4: Collaboration & Leadership",
								format: "yesNo",
							},
							{
								key: "ga5",
								label: "GA5",
								tooltip:
									"Graduate Attribute 5: Ethical & Social Responsibility",
								format: "yesNo",
							},
							{
								key: "ga6",
								label: "GA6",
								tooltip: "Graduate Attribute 6: Lifelong Learning",
								format: "yesNo",
							},
						],
						emptyText: "No department statements recorded",
					},
				},
				{
					type: "table",
					table: {
						title: "Coverage Check",
						path: "departmentCoverageCheck",
						columns: [
							{
								key: "key",
								label: "Element",
								readOnly: true,
								source: "↪ F01",
							},
							{
								key: "value",
								label: "Supported by at least one department statement",
								format: "yesNo",
								readOnly: true,
								source: "↪ F01",
							},
						],
						emptyText: "No department coverage check filed",
					},
				},
			],
		},
		{
			title: "Section C: PEO Alignment with VMG and GAs",
			description:
				"Check every VMG element and GA the PEO directly supports, then complete the Coverage Check. P = Educational Philosophy; CV = Core Values.",
			blocks: [
				{
					type: "table",
					table: {
						path: "peoAlignmentRows",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add PEO",
						columns: [
							{ key: "peoCode", label: "PEO" },
							{
								key: "statement",
								label: "PEO Statement",
								multiline: true,
							},
							{ key: "departmentStatements", label: "Dept. Stmt(s)" },
							{
								key: "p",
								label: "Mission: P",
								tooltip: "Institutional Philosophy alignment",
								format: "yesNo",
							},
							{
								key: "v",
								label: "Vision (V)",
								tooltip: "Institutional Vision alignment",
								format: "yesNo",
							},
							{
								key: "m",
								label: "Mission (M)",
								tooltip: "Institutional Mission alignment",
								format: "yesNo",
							},
							{
								key: "g",
								label: "Goals (G)",
								tooltip: "Institutional Goals alignment",
								format: "yesNo",
							},
							{
								key: "cv",
								label: "Core Values (CV)",
								tooltip: "JMCFI Core Values alignment",
								format: "yesNo",
							},
							{
								key: "ga1",
								label: "GA1",
								tooltip: "Graduate Attribute 1: Professional Competence",
								format: "yesNo",
							},
							{
								key: "ga2",
								label: "GA2",
								tooltip: "Graduate Attribute 2: Critical & Innovative Thinking",
								format: "yesNo",
							},
							{
								key: "ga3",
								label: "GA3",
								tooltip: "Graduate Attribute 3: Effective Communication",
								format: "yesNo",
							},
							{
								key: "ga4",
								label: "GA4",
								tooltip: "Graduate Attribute 4: Collaboration & Leadership",
								format: "yesNo",
							},
							{
								key: "ga5",
								label: "GA5",
								tooltip:
									"Graduate Attribute 5: Ethical & Social Responsibility",
								format: "yesNo",
							},
							{
								key: "ga6",
								label: "GA6",
								tooltip: "Graduate Attribute 6: Lifelong Learning",
								format: "yesNo",
							},
						],
						emptyText: "No PEO alignment recorded",
					},
				},
				{
					type: "table",
					table: {
						title: "Coverage Check (at least one PEO)",
						path: "peoCoverageCheck",
						columns: [
							{
								key: "key",
								label: "Element",
								readOnly: true,
								source: "↪ F01",
							},
							{
								key: "value",
								label: "Supported by at least one PEO",
								format: "yesNo",
								readOnly: true,
								source: "↪ F01",
							},
						],
						emptyText: "No PEO coverage check filed",
					},
				},
			],
		},
		{
			title: "Section D: PLO Alignment with GAs",
			description:
				"Check every GA the PLO develops and list the PEO(s) the PLO supports. Every GA should be developed by at least one PLO.",
			blocks: [
				{
					type: "table",
					table: {
						path: "ploAlignmentRows",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add PLO",
						columns: [
							{ key: "ploCode", label: "PLO" },
							{
								key: "statement",
								label: "PLO Statement",
								multiline: true,
							},
							{ key: "ga1", label: "GA1", format: "yesNo" },
							{ key: "ga2", label: "GA2", format: "yesNo" },
							{ key: "ga3", label: "GA3", format: "yesNo" },
							{ key: "ga4", label: "GA4", format: "yesNo" },
							{ key: "ga5", label: "GA5", format: "yesNo" },
							{ key: "ga6", label: "GA6", format: "yesNo" },
							{
								key: "peosSupported",
								label: "PEO(s) Supported",
								readOnly: true,
								source: "↪ F02",
							},
						],
						emptyText: "No PLO alignment recorded",
					},
				},
				{
					type: "table",
					table: {
						title: "Coverage Check (No. of PLOs per GA)",
						path: "ploCoverageCheck",
						columns: [
							{
								key: "key",
								label: "Graduate Attribute",
								readOnly: true,
								source: "↪ F01",
							},
							{
								key: "value",
								label: "No. of PLOs",
								readOnly: true,
								source: "↪ F01",
							},
						],
						emptyText: "No PLO coverage check filed",
					},
				},
				{
					type: "note",
					text: "Any PEO without a VMG link, or any GA without a supporting PLO, must be resolved by the Curriculum Committee and presented to the PAC before the academic year opens.",
				},
			],
			signatures: PAC_VALIDATION_SIGNATURES,
		},
	],
};

export const ploPeoMatrixLayout: FormLayout = {
	title: "PLO-to-PEO Mapping Matrix",
	metadata: [
		{ label: "Phase", value: "PLAN" },
		{ label: "Evidence", value: "Design / Alignment" },
		{
			label: "Deadline",
			value: "Before each AY; validated annually by PAC (F37)",
		},
		{ label: "Retention", value: "Permanent" },
	],
	approval:
		"PAC Chair validation (revalidated yearly through F37). No Dean signature slot. Does not go to VPAA.",
	purpose:
		"Show how each PLO contributes to each PEO, so PLO attainment at graduation can be traced to the PEOs expected of alumni about five years after graduation. This links the VMG-to-GAs, PEOs, PLOs Mapping Matrix with the CLO-PLO Curriculum Map with I-P-D Level Designations.",
	sections: [
		{
			title: "Section A: Program Identification",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.programTitle",
							label: "Program Title",
							readOnly: true,
							source: "↪ F01",
						},
						{
							key: "header.academicYear",
							label: "Academic Year",
							readOnly: true,
							source: "↪ F01",
						},
						{
							key: "header.departmentChair",
							label: "Department Chair",
							readOnly: true,
							source: "↪ F01",
						},
						{
							key: "header.reviewDate",
							label: "Review Date",
							format: "date",
						},
						{
							key: "header.curriculumCommitteeChair",
							label: "Curriculum Committee Chair",
							readOnly: true,
							source: "↪ F01",
						},
						{ key: "header.revisionNumber", label: "Revision Number" },
						{
							key: "header.dateFiledWithAqau",
							label: "Date Filed with AQAU",
							format: "date",
						},
					],
				},
			],
		},
		{
			title: "Section B: PEO Directory",
			description:
				"College PEO statements are shared by all programs. Approved changes are carried from the College PAC PEO Validation Summary.",
			blocks: [
				{
					type: "table",
					table: {
						path: "peoDirectory",
						columns: [
							{
								key: "peoCode",
								label: "PEO Code",
								readOnly: true,
								source: "↪ F01",
							},
							{
								key: "statement",
								label: "College PEO Statement",
								multiline: true,
								readOnly: true,
								source: "↪ F01",
							},
							{
								key: "linkedVmgGa",
								label: "Linked VMG / GA",
								readOnly: true,
								source: "↪ F01",
							},
						],
						filedColumns: [
							{ key: "peoCode", label: "PEO Code" },
							{
								key: "statement",
								label: "College PEO Statement (shared by all programs)",
							},
							{ key: "linkedVmgGa", label: "Linked VMG / GA (from F01)" },
						],
						emptyText: "No PEOs recorded",
					},
				},
			],
		},
		{
			title: "Section C: PLO-to-PEO Mapping Matrix",
			description:
				"H = High (direct and substantial contribution), M = Medium, L = Low; leave blank when there is no contribution. Every PLO should contribute to at least one PEO, and every PEO should have at least one supporting PLO at H or M level.",
			blocks: [
				{
					type: "table",
					table: {
						path: "ploPeoRows",
						editable: true,
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: "↪ F01",
							},
							{
								key: "statement",
								label: "PLO Statement (abbreviated)",
								multiline: true,
								readOnly: true,
								source: "↪ F01",
							},
							{
								key: "peo1",
								label: "PEO1",
								options: ["H", "M", "L"],
							},
							{
								key: "peo2",
								label: "PEO2",
								options: ["H", "M", "L"],
							},
							{
								key: "peo3",
								label: "PEO3",
								options: ["H", "M", "L"],
							},
							{
								key: "peo4",
								label: "PEO4",
								options: ["H", "M", "L"],
							},
							{
								key: "noOfPeosSupported",
								label: "No. of PEOs Supported",
								readOnly: true,
								source: "↪ F02",
							},
						],
						emptyText: "No PLO-to-PEO mappings recorded",
					},
				},
				{
					type: "table",
					table: {
						title: "Coverage Check (No. of PLOs at H or M)",
						path: "coverageCheck",
						columns: [
							{
								key: "key",
								label: "PEO",
								readOnly: true,
								source: "↪ F02",
							},
							{
								key: "value",
								label: "No. of PLOs at H or M",
								readOnly: true,
								source: "↪ F02",
							},
						],
						emptyText: "No PEO coverage check filed",
					},
				},
				{
					type: "note",
					text: "Resolve any coverage gap through the Curriculum Committee and present it to the PAC before the academic year opens. This matrix is the reference for the PEO Attainment Report.",
				},
			],
			signatures: PAC_VALIDATION_SIGNATURES,
		},
	],
};

export const curriculumMapLayout: FormLayout = {
	title: "CLO-PLO Curriculum Map with I-P-D Level Designations",
	metadata: [
		{ label: "Phase", value: "PLAN" },
		{ label: "Evidence", value: "Design / Indirect" },
		{ label: "Deadline", value: "Before each AY (to AQAU)" },
		{ label: "Retention", value: "Permanent" },
	],
	approval:
		"Curriculum Committee review. No Dean signature slot. Does not go to VPAA.",
	purpose:
		"Define the developmental sequence of every PLO across all year levels for the full curriculum. I = Introduce, P = Practice, D = Demonstrate (professional standard). I-P-D stages are designated per CLO, not by year level. Every PLO must have at least one D-level course in Year 3 or Year 4.",
	sections: [
		{
			title: "Section A: Program Identification",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.programTitle",
							label: "Program Title",
							readOnly: true,
							source: "↪ F01",
						},
						{
							key: "header.academicYear",
							label: "Academic Year",
							readOnly: true,
							source: "↪ F01",
						},
						{
							key: "header.departmentChair",
							label: "Department Chair",
							readOnly: true,
							source: "↪ F01",
						},
						{
							key: "header.reviewDate",
							label: "Review Date",
							format: "date",
						},
						{
							key: "header.curriculumCommitteeChair",
							label: "Curriculum Committee Chair",
							readOnly: true,
							source: "↪ F01",
						},
						{ key: "header.revisionNumber", label: "Revision Number" },
						{
							key: "header.dateFiledWithAqau",
							label: "Date Filed with AQAU",
							format: "date",
						},
					],
				},
			],
		},
		{
			title: "Section B: PLO Directory",
			description: "Enter all PLOs before completing the matrix.",
			blocks: [
				{
					type: "table",
					table: {
						path: "directoryRows",
						editable: true,
						columns: [
							{
								key: "code",
								label: "PLO Code",
								readOnly: true,
								source: "↪ F01",
							},
							{
								key: "statement",
								label: "PLO Full Statement",
								multiline: true,
								readOnly: true,
								source: "↪ F01",
							},
							{
								key: "evidenceSources",
								label: "Primary Evidence Source",
							},
							{
								key: "dStageCourse",
								label: "First D-Stage Course",
								readOnly: true,
								source: "↪ F03",
							},
							{
								key: "validationStatus",
								label: "Validation Status (PAC)",
								readOnly: true,
								source: "↪ F37",
							},
						],
						filedColumns: [
							{ key: "code", label: "PLO Code" },
							{ key: "statement", label: "PLO Full Statement" },
							{ key: "evidenceSources", label: "Primary Evidence Source" },
							{
								key: "dStageCourse",
								label: "First CLO-PLO Matrix Designated D-Stage Course",
							},
							{ key: "validationStatus", label: "Validation Status (PAC)" },
						],
						emptyText: "No PLOs recorded",
					},
				},
				{
					type: "note",
					text: "Primary Evidence Source: Exam, Rubric, Portfolio, Capstone or OJT. Validation Status: Confirmed, Pending Review or Needs Update.",
				},
			],
		},
		{
			title: "Section C: CLO-PLO Matrix",
			description:
				"Cell format: D / CLO3. Leave blank if the course does not address the PLO. I = Introduce, P = Practice, D = Demonstrate.",
			blocks: [
				{
					type: "table",
					table: {
						path: "courseRows",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add course row",
						groupBy: "yearLevel",
						groupLabels: {
							"1": "Year 1",
							"2": "Year 2",
							"3": "Year 3",
							"4": "Year 4",
						},
						columns: [
							{ key: "yearLevel", label: "Year Level", readOnly: true },
							{ key: "courseCode", label: "Course Code", readOnly: true },
							{ key: "courseTitle", label: "Course Title", readOnly: true },
							{ key: "cells", label: "CLO / Stage per PLO", format: "matrix" },
						],
						filedColumns: [
							{ key: "yearLevel", label: "Year Level" },
							{
								key: "course",
								label: "Course Title / Code",
								joinKeys: ["courseTitle", "courseCode"],
							},
							{
								key: "plo1",
								label: "PLO1",
								arrayMatch: {
									path: "cells",
									key: "ploCode",
									value: "PLO1",
									fields: ["stage", "cloCodes"],
									joinWith: " / ",
								},
								readOnly: true,
							},
							{
								key: "plo2",
								label: "PLO2",
								arrayMatch: {
									path: "cells",
									key: "ploCode",
									value: "PLO2",
									fields: ["stage", "cloCodes"],
									joinWith: " / ",
								},
								readOnly: true,
							},
							{
								key: "plo3",
								label: "PLO3",
								arrayMatch: {
									path: "cells",
									key: "ploCode",
									value: "PLO3",
									fields: ["stage", "cloCodes"],
									joinWith: " / ",
								},
								readOnly: true,
							},
							{
								key: "plo4",
								label: "PLO4",
								arrayMatch: {
									path: "cells",
									key: "ploCode",
									value: "PLO4",
									fields: ["stage", "cloCodes"],
									joinWith: " / ",
								},
								readOnly: true,
							},
							{
								key: "plo5",
								label: "PLO5",
								arrayMatch: {
									path: "cells",
									key: "ploCode",
									value: "PLO5",
									fields: ["stage", "cloCodes"],
									joinWith: " / ",
								},
								readOnly: true,
							},
							{
								key: "plo6",
								label: "PLO6",
								arrayMatch: {
									path: "cells",
									key: "ploCode",
									value: "PLO6",
									fields: ["stage", "cloCodes"],
									joinWith: " / ",
								},
								readOnly: true,
							},
							{
								key: "plo7",
								label: "PLO7+",
								arrayMatch: {
									path: "cells",
									key: "ploCode",
									value: "PLO7",
									fields: ["stage", "cloCodes"],
									joinWith: " / ",
								},
								readOnly: true,
							},
						],
						emptyText: "No courses mapped",
					},
				},
				{ type: "note", text: "Section C: Coverage Check" },
				{
					type: "table",
					table: {
						path: "coverageCheck",
						columns: [
							{
								key: "key",
								label: "PLO",
								readOnly: true,
								source: "↪ F03",
							},
							{
								key: "value",
								label: "D-level present",
								format: "yesNo",
								readOnly: true,
								source: "↪ F03",
							},
						],
						emptyText: "No coverage check filed",
					},
				},
			],
			signatures: [
				{
					role: "Prepared by (Program Chair)",
					nameKey: "signatures.programChair.name",
					designationKey: "signatures.programChair.designation",
					dateKey: "signatures.programChair.date",
				},
				{
					role: "Reviewed by (Curriculum Committee)",
					nameKey: "signatures.curriculumCommittee.name",
					designationKey: "signatures.curriculumCommittee.designation",
					dateKey: "signatures.curriculumCommittee.date",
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

export const portfolioRoadmapLayout: FormLayout = {
	title: "Portfolio Roadmap and Rubric Standards (Portfolio Programs)",
	metadata: [
		{ label: "Phase", value: "PLAN" },
		{ label: "Evidence", value: "Direct (Design)" },
		{ label: "Deadline", value: "Before AY opens" },
		{ label: "Retention", value: "Permanent" },
	],
	approval:
		"Dean endorsement. The checklist also requires PAC review and endorsement. Does not go to VPAA.",
	purpose:
		"Define portfolio milestones, CLO/PLO evidence mapping and rubric standards per year level, and record rubric calibration with an industry practitioner. An uncalibrated rubric cannot be used as primary evidence; programs without this form may not use portfolio assessment as primary CLO/PLO evidence for that academic year.",
	sections: [
		{
			title: "Part 1: Program and Portfolio Overview",
			headingLevel: 3,
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.program",
							label: "Program Title",
							readOnly: true,
							source: "↪ F01",
						},
						{
							key: "header.specializationTrack",
							label: "Specialization / Track",
						},
						{
							key: "header.collegeDepartment",
							label: "College / Department",
							readOnly: true,
							source: "↪ F01",
						},
						{
							key: "header.academicYear",
							label: "Academic Year",
							readOnly: true,
							source: "↪ F01",
						},
						{
							key: "header.programChair",
							label: "Program Chair",
							readOnly: true,
							source: "↪ F05",
						},
						{ key: "header.obeCoordinator", label: "OBE Coordinator" },
						{
							key: "header.datePrepared",
							label: "Date Prepared",
							format: "date",
						},
						{
							key: "header.reviewedByAqauCurriculumCommittee",
							label: "Reviewed by AQAU / Curriculum Committee",
						},
						{
							key: "header.dateAqauReview",
							label: "Date of AQAU Review",
							format: "date",
						},
						{
							key: "header.dateFiledWithAqau",
							label: "Date Filed with AQAU",
							format: "date",
						},
					],
				},
				{ type: "note", text: "1.2: Portfolio Overview and Rationale" },
				{
					type: "fields",
					fields: [
						{
							key: "portfolioOverview.type",
							label: "Portfolio Type / Format",
							options: ["Digital", "Physical", "Hybrid"],
						},
						{
							key: "portfolioOverview.storagePlatform",
							label: "Storage Platform",
							multiline: true,
						},
						{
							key: "portfolioOverview.titleGivenToStudents",
							label: "Portfolio Title Given to Students",
						},
						{
							key: "portfolioOverview.rationale",
							label: "Rationale",
							multiline: true,
						},
					],
				},
				{
					type: "note",
					text: "Specify the folder structure. Write 2–4 sentences connecting the portfolio to PLO evidence and professional practice in the field.",
				},
				{ type: "note", text: "1.3: PLOs Primarily Evidenced by Portfolio" },
				{
					type: "table",
					table: {
						path: "portfolioPloRows",
						columns: [
							{
								key: "ploCode",
								label: "PLO Code",
								readOnly: true,
								source: "↪ F01",
							},
							{
								key: "statement",
								label: "PLO Statement (full)",
								multiline: true,
								readOnly: true,
								source: "↪ F01",
							},
							{
								key: "evidenceYearLevel",
								label: "Primary Evidence Year Level",
								options: ["Year 1", "Year 2", "Year 3", "Year 4"],
								readOnly: true,
								source: "↪ F03",
							},
							{
								key: "ipdStage",
								label: "I-P-D Stage",
								tooltip: "I = Introduce, P = Practice, D = Demonstrate",
								options: ["I", "P", "D"],
								readOnly: true,
								source: "↪ F03",
							},
							{
								key: "otherAssessmentTools",
								label: "Other Assessment Tools",
								readOnly: true,
								source: "↪ F03",
							},
						],
						emptyText: "No portfolio PLOs recorded",
					},
				},
			],
		},
		{
			title: "Part 2: Four-Year Portfolio Roadmap",
			headingLevel: 3,
			description:
				"Define what students must include at each semester. Every output must map to CLOs, PLOs, Bloom's level and I-P-D stage. Distribute the roadmap to students on Day 1 of Year 1. Benchmark: at least 70% CLO attainment.",
			blocks: [
				{
					type: "table",
					table: {
						path: "roadmapRows",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add portfolio output",
						groupBy: "yearLevel",
						groupLabels: {
							"1": "Year 1",
							"2": "Year 2",
							"3": "Year 3",
							"4": "Year 4",
						},
						columns: [
							{ key: "yearLevel", label: "Year Level" },
							{ key: "milestone", label: "Semester / Entry" },
							{
								key: "description",
								label: "Portfolio Output / Deliverable",
								multiline: true,
							},
							{
								key: "closEvidenced",
								label: "CLO(s) Evidenced",
								readOnly: true,
								source: "↪ F03",
							},
							{
								key: "ploAlignment",
								label: "PLO(s) Evidenced",
								readOnly: true,
								source: "↪ F03",
							},
							{ key: "bloomsLevelAndIpd", label: "Bloom's Level & I-P-D" },
							{
								key: "assessmentEvent",
								label: "Evidence / Assessment Event",
								options: ["Check-in", "Formal Review", "Exhibition"],
							},
						],
						emptyText: "No roadmap outputs recorded",
					},
				},
				{ type: "note", text: "Portfolio Check-in Schedule" },
				{
					type: "table",
					table: {
						path: "checkInSchedule",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add check-in",
						columns: [
							{ key: "yearLevel", label: "Year Level" },
							{ key: "semester", label: "Sem" },
							{ key: "week", label: "Week" },
							{
								key: "purposeAndFocus",
								label: "Check-in Purpose and CLO/PLO Focus",
								multiline: true,
							},
							{ key: "rubricCriteria", label: "Rubric Criteria to Assess" },
							{
								key: "feedbackMethod",
								label: "Feedback Method",
								options: ["Written", "Panel", "Conference"],
							},
							{
								key: "filedInPortfolioRecord",
								label: "Filed in Portfolio Record?",
								format: "yesNo",
							},
						],
						emptyText: "No check-ins scheduled",
					},
				},
				{ type: "note", text: "Year 3 Formal Portfolio Review" },
				{
					type: "fields",
					fields: [
						{
							key: "year3Review.panelMember1",
							label: "Panel Member 1 (Faculty name and designation)",
						},
						{
							key: "year3Review.panelMember2",
							label: "Panel Member 2 (Faculty name and designation)",
						},
						{
							key: "year3Review.industryPractitioner",
							label:
								"Industry Practitioner (name, organization, professional role; required)",
						},
						{
							key: "year3Review.scheduledDate",
							label: "Review Scheduled Date (Semester 1, Year 3)",
							format: "date",
						},
						{
							key: "year3Review.cqiAction",
							label: "CQI Action for Students Below 70% on Any Criterion",
							multiline: true,
						},
					],
				},
				{ type: "note", text: "Year 4 Capstone Exhibition" },
				{
					type: "fields",
					fields: [
						{ key: "year4Exhibition.title", label: "Exhibition Title" },
						{
							key: "year4Exhibition.scheduledDate",
							label: "Scheduled Date (Semester 2, Year 4)",
							format: "date",
						},
						{ key: "year4Exhibition.venueFormat", label: "Venue / Format" },
						{
							key: "year4Exhibition.minimumIndustryGuests",
							label: "Minimum Industry Guests Required",
							readOnly: true,
						},
						{
							key: "year4Exhibition.dLevelPlosAndEvidence",
							label: "D-level PLOs to be Demonstrated and Their Evidence",
							multiline: true,
						},
					],
				},
				{
					type: "table",
					table: {
						title: "Industry Guests",
						path: "year4Exhibition.guests",
						editable: true,
						addable: true,
						removable: true,
						maxRows: 3,
						addLabel: "Add industry guest",
						columns: [
							{ key: "guestName", label: "Guest Name" },
							{ key: "organization", label: "Organization" },
						],
						emptyText: "No industry guests listed",
					},
				},
				{
					type: "note",
					text: "Minimum industry guests: 3 (mandatory).",
				},
			],
		},
		{
			title: "Part 3: Portfolio Rubric Standards",
			headingLevel: 3,
			description:
				"Every criterion must map to a CLO and PLO, specify Bloom's level and I-P-D stage, provide observable output-specific descriptors for all four performance levels, and be calibrated with an industry practitioner before the academic year opens.",
			blocks: [
				{
					type: "table",
					table: {
						title: "Rubric Scale",
						staticRows: [
							{
								level: "Exceptional",
								score: "9–10",
								percentage: "85–100%",
							},
							{ level: "Proficient", score: "7–8", percentage: "70–84%" },
							{ level: "Basic", score: "6", percentage: "60%" },
							{ level: "Below Basic", score: "≤5", percentage: "Below 60%" },
						],
						columns: [
							{ key: "level", label: "Performance Level", readOnly: true },
							{ key: "score", label: "Score", readOnly: true },
							{ key: "percentage", label: "Percentage", readOnly: true },
						],
					},
				},
				{
					type: "table",
					table: {
						title:
							"3.1 Rubric Criteria Summary and 3.2 Detailed Criterion Blocks",
						path: "rubricRows",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add rubric criterion",
						columns: [
							{ key: "criterionNumber", label: "#" },
							{ key: "criterionName", label: "Criterion Name / Label" },
							{
								key: "cloCode",
								label: "CLO Code",
								readOnly: true,
								source: "↪ F03",
							},
							{
								key: "ploCode",
								label: "PLO Code",
								readOnly: true,
								source: "↪ F03",
							},
							{
								key: "bloomsLevel",
								label: "Bloom's Level",
								options: [
									"Remember",
									"Understand",
									"Apply",
									"Analyze",
									"Evaluate",
									"Create",
								],
							},
							{
								key: "ipdStage",
								label: "I-P-D Stage",
								tooltip: "I = Introduce, P = Practice, D = Demonstrate",
								options: ["I", "P", "D"],
								readOnly: true,
								source: "↪ F03",
							},
							{ key: "weightPct", label: "Weight", format: "percent" },
							{ key: "yearLevels", label: "Year Level(s) Applicable" },
							{
								key: "description",
								label: "Criterion Description",
								multiline: true,
							},
							{
								key: "rubricLevels",
								label: "Four-Level Descriptors",
							},
							{ key: "assessmentEvents", label: "Assessment Event(s)" },
							{ key: "calibrated", label: "Calibrated", format: "yesNo" },
							{
								key: "dateCalibrated",
								label: "Date Calibrated with Industry Practitioner",
								format: "date",
							},
						],
						filedColumns: [
							{ key: "criterionNumber", label: "#" },
							{ key: "criterionName", label: "Criterion Name" },
							{ key: "cloCode", label: "CLO Code" },
							{ key: "ploCode", label: "PLO Code" },
							{ key: "bloomsLevel", label: "Bloom's Level" },
							{ key: "ipdStage", label: "I-P-D Stage" },
							{
								key: "weightYear",
								label: "Weight (%) & Year Level",
								joinKeys: ["weightPct", "yearLevels"],
								joinWith: " · ",
							},
						],
						emptyText: "No rubric criteria recorded",
					},
				},
				{
					type: "table",
					table: {
						title: "Required Total",
						staticRows: [{ total: "TOTAL", weightPct: 100 }],
						columns: [
							{ key: "total", label: "Criteria", readOnly: true },
							{
								key: "weightPct",
								label: "Total Weight",
								format: "percent",
								readOnly: true,
								source: "↪ F04",
							},
						],
					},
				},
				{
					type: "table",
					table: {
						title: "3.2 Detailed Criterion Block",
						staticRows: [
							{ exceptional: "", proficient: "", basic: "", belowBasic: "" },
						],
						columns: [
							{ key: "exceptional", label: "Exceptional (9–10)" },
							{ key: "proficient", label: "Proficient (7–8)" },
							{ key: "basic", label: "Basic (6)" },
							{ key: "belowBasic", label: "Below Basic (≤5)" },
						],
					},
				},
			],
		},
		{
			title: "Part 4: CLO Attainment Computation Guide",
			headingLevel: 3,
			blocks: [
				{
					type: "table",
					table: {
						staticRows: [
							{
								step: "1",
								action: "Score individual output",
								instruction:
									"Score every rubric criterion on the 10-point scale and record it in Portfolio and Assessment Records with CLO Evidence.",
							},
							{
								step: "2",
								action: "CLO attainment per criterion",
								instruction:
									"(Average rubric score ÷ 10) × 100, as recorded in Portfolio and Assessment Records with CLO Evidence.",
							},
							{
								step: "3",
								action: "PLO attainment from portfolio",
								instruction: "Average the CLO attainments mapped to the PLO.",
							},
							{
								step: "4",
								action: "Enter in CAR and tracking sheet",
								instruction:
									"Enter portfolio CLO attainment in Course Assessment Report (CAR); enter cohort averages in Cohort PLO Tracking.",
							},
						],
						columns: [
							{ key: "step", label: "Step", readOnly: true },
							{ key: "action", label: "Action", readOnly: true },
							{
								key: "instruction",
								label: "Formula / Instruction",
								readOnly: true,
							},
						],
					},
				},
				{
					type: "table",
					table: {
						title: "Year-Level Benchmarks and Actions",
						staticRows: [
							{
								yearLevel: "Year 1",
								ipdStage: "As designated in the CLO-PLO Curriculum Map",
								benchmark: "≥70% per CLO criterion",
								threshold: "Below 70% = CQI action triggered",
								action:
									"Formative written feedback; note in the check-in record; monitor in Year 2.",
							},
							{
								yearLevel: "Year 2",
								ipdStage: "As designated per CLO, not by year level",
								benchmark: "≥70% per CLO criterion",
								threshold: "Below 70% = CQI trigger",
								action:
									"Faculty review; CQI Action Plan within 4 weeks; targeted remediation.",
							},
							{
								yearLevel: "Year 3",
								ipdStage: "As designated per CLO, not by year level",
								benchmark: "≥70% per CLO criterion",
								threshold: "Below 70% = CQI action triggered",
								action:
									"Written remediation plan within 2 weeks; monitor Semester 2.",
							},
							{
								yearLevel: "Year 4",
								ipdStage: "As designated in the CLO-PLO Curriculum Map",
								benchmark: "≥70% per CLO at capstone level",
								threshold: "Below 70% = CQI action triggered; Dean notified",
								action:
									"Immediate CQI and Dean notification. A second consecutive year triggers Enhanced Monitoring with Dean-level review each term and a Dean-led review of capstone design and rubrics; a Systemic Gap Report applies only at the third or later consecutive NOT-MET cycle.",
							},
						],
						columns: [
							{ key: "yearLevel", label: "Year Level", readOnly: true },
							{ key: "ipdStage", label: "I-P-D Stage", readOnly: true },
							{
								key: "benchmark",
								label: "CLO Attainment Benchmark",
								readOnly: true,
							},
							{
								key: "threshold",
								label: "Status Threshold",
								readOnly: true,
							},
							{
								key: "action",
								label: "Action if Below Benchmark",
								readOnly: true,
							},
						],
						filedColumns: [
							{ key: "yearLevel", label: "Year Level" },
							{ key: "benchmark", label: "Benchmark" },
							{ key: "action", label: "Action if Below 70%" },
						],
					},
				},
			],
		},
		{
			title: "Part 5: Rubric Calibration Record",
			headingLevel: 3,
			description:
				"Calibrate with at least one active industry practitioner before the academic year opens. The record must be signed by all participants and filed with AQAU within 5 working days of the session.",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "calibration.sessionDate",
							label: "Date of Session",
							format: "date",
						},
						{ key: "calibration.venueMode", label: "Venue / Mode" },
						{
							key: "calibration.industryPractitionerName",
							label: "Industry Practitioner Name",
						},
						{
							key: "calibration.organizationDesignation",
							label: "Organization / Designation",
						},
						{
							key: "calibration.facultyParticipants",
							label: "Faculty Participants",
							multiline: true,
						},
						{
							key: "calibration.sampleOutputCount",
							label: "No. of Sample Outputs Used",
						},
					],
				},
				{
					type: "table",
					table: {
						path: "calibrationRows",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add calibration criterion",
						columns: [
							{ key: "criterionNumber", label: "#" },
							{
								key: "criterionName",
								label: "Criterion",
								readOnly: true,
								source: "↪ F04",
							},
							{ key: "assessor1Score", label: "Assessor 1 (0–10)" },
							{ key: "assessor2Score", label: "Assessor 2 (0–10)" },
							{
								key: "industryPractitionerScore",
								label: "Industry Practitioner (0–10)",
							},
							{
								key: "maxDifference",
								label: "Max Diff.",
								readOnly: true,
								source: "↪ F04",
							},
							{
								key: "agreement",
								label: "Agreement (diff ≤2)",
								readOnly: true,
								source: "↪ F04",
							},
							{
								key: "descriptorRevised",
								label: "Descriptor Revised?",
								format: "yesNo",
							},
						],
						emptyText: "No calibration scores recorded",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "calibration.descriptorRevisionSummary",
							label: "Summary of Descriptor Revisions",
							multiline: true,
						},
					],
				},
			],
			signatures: [
				{
					role: "Prepared by (Program Chair)",
					nameKey: "signatures.programChair.name",
					designationKey: "signatures.programChair.designation",
					dateKey: "signatures.programChair.date",
				},
				{
					role: "Industry Practitioner",
					nameKey: "signatures.industryPractitioner.name",
					designationKey: "signatures.industryPractitioner.designation",
					dateKey: "signatures.industryPractitioner.date",
				},
				{
					role: "Received by (AQAU)",
					nameKey: "signatures.aqau.name",
					designationKey: "signatures.aqau.designation",
					dateKey: "signatures.aqau.date",
				},
			],
		},
		{
			title: "Part 6: Compliance Checklist",
			headingLevel: 3,
			blocks: [
				// shortcut: checklist booleans need a normalized payload; the current service stores complianceChecklist as string labels.
				{
					type: "checklist",
					items: [
						{
							key: "compliance.allYearLevelMilestonesComplete",
							label:
								"All four year-level milestone sections are complete with CLO/PLO mapping for every portfolio output.",
						},
						{
							key: "compliance.criteriaSummaryComplete",
							label:
								"The Rubric Criteria Summary lists all criteria with CLO, PLO, Bloom's level, I-P-D stage and weight; total weight = 100%.",
						},
						{
							key: "compliance.allDescriptorLevelsComplete",
							label:
								"Each criterion block has observable, output-specific descriptors for all four performance levels.",
						},
						{
							key: "compliance.industryCalibrationFiled",
							label:
								"Calibration was conducted with at least one active industry practitioner; the record is signed and filed.",
						},
						{
							key: "compliance.year3PanelConfirmed",
							label:
								"The Year 3 Formal Portfolio Review panel is confirmed and the remediation protocol is documented.",
						},
						{
							key: "compliance.year4ExhibitionPlanned",
							label:
								"The Year 4 Capstone Exhibition and industry guest list (minimum 3) are confirmed or planned.",
						},
						{
							key: "compliance.portfolioFolderDefined",
							label:
								"Portfolio folder setup and naming conventions are defined in the student communication plan.",
						},
						{
							key: "compliance.pacEndorsed",
							label: "PAC reviewed and endorsed this form.",
						},
					],
				},
			],
			signatures: [
				{
					role: "Prepared by (Program Chair)",
					nameKey: "signatures.programChair.name",
					designationKey: "signatures.programChair.designation",
					dateKey: "signatures.programChair.date",
				},
				{
					role: "Endorsed by (Dean)",
					nameKey: "signatures.dean.name",
					designationKey: "signatures.dean.designation",
					dateKey: "signatures.dean.date",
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

export const assessmentCalendarLayout: FormLayout = {
	title: "Assessment Calendar with Cohort Tracking Milestones",
	metadata: [
		{ label: "Phase", value: "PLAN" },
		{ label: "Evidence", value: "Planning" },
		{ label: "Deadline", value: "Before each AY" },
		{ label: "Retention", value: "5 years" },
	],
	approval: "Dean approval only.",
	purpose:
		"Establish a binding calendar of all assessment events, cohort tracking milestones, portfolio check-ins, Exit Surveys, CLO Achievement Perception Surveys, PAC meetings and CQI deadlines. Deviations require written Program Chair approval.",
	sections: [
		{
			title: "1. Program and AY Information",
			description:
				"The Program Chair name recorded here is the canonical source carried by later program forms.",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.program",
							label: "Program",
							readOnly: true,
							source: "↪ F01",
						},
						{ key: "header.programChair", label: "Program Chair" },
						{
							key: "header.academicYear",
							label: "Academic Year",
							readOnly: true,
							source: "↪ F01",
						},
						{
							key: "header.dateApprovedByDean",
							label: "Date Approved by Dean",
							format: "date",
						},
						{
							key: "header.dateFiledWithAqau",
							label: "Date Filed with AQAU",
							format: "date",
						},
						{
							key: "header.dateDistributed",
							label: "Date Distributed",
							format: "date",
						},
					],
				},
			],
		},
		{
			title: "2. Semester 1 Calendar (pre-filled)",
			blocks: [
				{
					type: "table",
					table: {
						path: "events",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add program milestone",
						groupBy: "section",
						groupValue: "semester1",
						groupLabels: {
							semester1: "2. Semester 1 Calendar",
							annual_and_semester2: "3. Annual and Semester 2 Events",
							program_specific: "4. Program-Specific Additional Events",
						},
						readOnlyWhenTrue: "isTemplate",
						columns: [
							{ key: "periodWeeks", label: "Period / Weeks" },
							{
								key: "activity",
								label: "Activity / Milestone",
								multiline: true,
							},
							{ key: "cohortYears", label: "Cohort(s)" },
							{ key: "responsibleParty", label: "Responsible" },
							{ key: "outputForms", label: "Output / Form" },
						],
						emptyText: "No milestones recorded",
					},
				},
			],
		},
		{
			title: "3. Annual and Semester 2 Events",
			blocks: [
				{
					type: "table",
					table: {
						path: "events",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add program milestone",
						groupBy: "section",
						groupValue: "annual_and_semester2",
						groupLabels: {
							semester1: "2. Semester 1 Calendar",
							annual_and_semester2: "3. Annual and Semester 2 Events",
							program_specific: "4. Program-Specific Additional Events",
						},
						readOnlyWhenTrue: "isTemplate",
						columns: [
							{ key: "periodWeeks", label: "When" },
							{
								key: "activity",
								label: "Activity",
								multiline: true,
							},
							{ key: "cohortYears", label: "Cohort(s)" },
							{ key: "responsibleParty", label: "Responsible" },
							{ key: "outputForms", label: "Form" },
						],
						emptyText: "No milestones recorded",
					},
				},
			],
		},
		{
			title: "4. Program-Specific Additional Events",
			description:
				"Free-form rows (board exam prep, field visits, competitions).",
			blocks: [
				{
					type: "table",
					table: {
						path: "events",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add program milestone",
						groupBy: "section",
						groupValue: "program_specific",
						groupLabels: {
							semester1: "2. Semester 1 Calendar",
							annual_and_semester2: "3. Annual and Semester 2 Events",
							program_specific: "4. Program-Specific Additional Events",
						},
						readOnlyWhenTrue: "isTemplate",
						columns: [
							{ key: "periodWeeks", label: "Period / Weeks" },
							{
								key: "activity",
								label: "Activity / Milestone",
								multiline: true,
							},
							{ key: "cohortYears", label: "Cohort(s)" },
							{ key: "responsibleParty", label: "Responsible" },
							{ key: "outputForms", label: "Output / Form" },
						],
						emptyText: "No milestones recorded",
					},
				},
			],
			signatures: [
				{
					role: "Prepared by (Program Chair)",
					nameKey: "signatures.programChair.name",
					designationKey: "signatures.programChair.designation",
					dateKey: "signatures.programChair.date",
				},
				{
					role: "Approved by (Dean)",
					nameKey: "signatures.dean.name",
					designationKey: "signatures.dean.designation",
					dateKey: "signatures.dean.date",
				},
			],
		},
	],
};

export const rubricTestBankRegistryLayout: FormLayout = {
	title: "Rubric Bank and Test Bank Registry",
	metadata: [
		{ label: "Phase", value: "PLAN" },
		{ label: "Evidence", value: "Registry" },
		{ label: "Deadline", value: "Per AY, updated before the term opens" },
		{ label: "Retention", value: "5 years" },
	],
	approval: "No approval signature. AQAU receives.",
	purpose:
		"Keep an official registry of every rubric and test bank the program uses to measure CLO and PLO attainment, with each criterion or item explicitly mapped to the CLO and PLO it measures. Creative, technical and performance-based programs file rubric calibration with industry practitioners as Portfolio Roadmap and Rubric Standards.",
	sections: [
		{
			title: "1. Program and Reporting Period",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.program",
							label: "Program",
							readOnly: true,
							source: "↪ F01",
						},
						{ key: "header.dean", label: "Dean" },
						{
							key: "header.academicYear",
							label: "Academic Year",
							readOnly: true,
							source: "↪ F01",
						},
						{
							key: "header.reportCovers",
							label: "Report Covers",
							options: ["1st Semester", "2nd Semester", "Full AY"],
						},
						{
							key: "header.dateSubmitted",
							label: "Date Submitted",
							format: "date",
						},
					],
				},
			],
		},
		{
			title: "2. Rubric Bank Registry (one row per criterion)",
			description:
				"Every rubric must explicitly map each criterion to the CLO and PLO it measures. Enter one row per criterion; a rubric with four criteria takes four rows.",
			blocks: [
				{
					type: "table",
					table: {
						path: "rubricBankRows",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add rubric criterion",
						columns: [
							{ key: "rubricCode", label: "Rubric Code" },
							{
								key: "courseCodeOrAssessmentTask",
								label: "Course Code / Assessment Task",
								readOnly: true,
								source: "↪ F08",
							},
							{
								key: "criterionName",
								label: "Rubric Criterion",
								readOnly: true,
								source: "↪ F04",
							},
							{
								key: "cloMeasured",
								label: "CLO Measured",
								readOnly: true,
								source: "↪ F03",
							},
							{
								key: "ploMeasured",
								label: "PLO Measured",
								readOnly: true,
								source: "↪ F03",
							},
							{
								key: "dateLastRevised",
								label: "Date Last Revised",
								format: "date",
							},
						],
						emptyText: "No rubric criteria registered",
					},
				},
			],
		},
		{
			title: "3. Rubric Calibration with Industry Practitioners",
			description:
				"Programs with creative, technical or performance-based outputs must calibrate rubrics with industry practitioners at least once per academic year. File each calibration record as Portfolio Roadmap and Rubric Standards.",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "calibration.programOutputType",
							label: "Program Output Type",
							options: [
								"Creative",
								"Technical",
								"Performance-based",
								"Not Applicable",
							],
						},
					],
				},
				{
					type: "table",
					table: {
						path: "calibrationRows",
						columns: [
							{
								key: "rubricCode",
								label: "Rubric Code",
								readOnly: true,
								source: "↪ F06",
							},
							{
								key: "calibrationDate",
								label: "Date of Calibration",
								format: "date",
								readOnly: true,
								source: "↪ F04",
							},
							{
								key: "industryPractitioner",
								label: "Industry Practitioner (Name, Position, Company)",
								readOnly: true,
								source: "↪ F04",
							},
							{
								key: "outcomeRevisions",
								label: "Outcome / Revisions Agreed",
								multiline: true,
								readOnly: true,
								source: "↪ F04",
							},
							{
								key: "filedInPortfolioRoadmap",
								label: "Filed as Portfolio Roadmap and Rubric Standards",
								format: "yesNo",
								readOnly: true,
								source: "↪ F04",
							},
						],
						emptyText: "No calibration records filed",
					},
				},
			],
		},
		{
			title:
				"4. Test Bank Registry (≥5 validated items per CLO per Bloom's level)",
			description:
				"Every test bank must identify the CLOs and PLOs its items measure and be supported by a Table of Specifications. AQAU keeps the official test bank; the named faculty member keeps a working copy. Show at least 5 validated items per CLO per Bloom's level, with item-analysis tags.",
			blocks: [
				{
					type: "table",
					table: {
						path: "testBankRows",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add test bank",
						columns: [
							{ key: "testBankCode", label: "Test Bank Code" },
							{ key: "courseCode", label: "Course Code" },
							{
								key: "assessmentPeriodType",
								label: "Assessment Period / Type",
							},
							{ key: "itemCount", label: "No. of Items" },
							{
								key: "closCovered",
								label: "CLOs Covered",
								readOnly: true,
								source: "↪ F03",
							},
							{
								key: "plosCovered",
								label: "PLOs Covered",
								readOnly: true,
								source: "↪ F03",
							},
							{ key: "tosAttached", label: "TOS Attached", format: "yesNo" },
							{ key: "workingCopyHolder", label: "Working-Copy Holder" },
						],
						emptyText: "No test banks registered",
					},
				},
			],
			signatures: [
				{
					role: "Prepared by (Dean / Program Chair)",
					nameKey: "signatures.deanOrProgramChair.name",
					designationKey: "signatures.deanOrProgramChair.designation",
					dateKey: "signatures.deanOrProgramChair.date",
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

export const cqiImplementationMonitoringLayout: FormLayout = {
	title: "CQI Action Implementation Monitoring Report",
	metadata: [
		{ label: "Phase", value: "DO" },
		{ label: "Evidence", value: "Planning / Evidence" },
		{ label: "Deadline", value: "Per AY" },
		{ label: "Retention", value: "5 years" },
	],
	approval:
		"Up to VPAA (receives). Deviations from actions need Dean approval.",
	purpose:
		"Monitor whether the CQI actions approved in the CQI Action Plan were implemented as planned and on time. Document each implemented change with its effective date, the responsible person's name and evidence of implementation. All deviations require Dean approval.",
	sections: [
		{
			title: "1. Program and Reporting Period",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.program",
							label: "Program",
							readOnly: true,
							source: "↪ F01",
						},
						{
							key: "header.dean",
							label: "Dean",
							readOnly: true,
							source: "↪ F06",
						},
						{
							key: "header.academicYear",
							label: "Academic Year",
							readOnly: true,
							source: "↪ F01",
						},
						{
							key: "header.reportCovers",
							label: "Report Covers",
							options: ["1st Semester", "2nd Semester", "Full AY"],
						},
						{
							key: "header.dateSubmitted",
							label: "Date Submitted",
							format: "date",
						},
					],
				},
			],
		},
		{
			title: "2. CQI Action Implementation Monitoring (from F28)",
			description:
				"Carry each action from the CQI Action Plan using its exact wording. Every implemented change must show the effective date and responsible person; actions approved in the previous cycle must be implemented before the term opens. Implementation status recorded here is carried to the CQI Action Plan and Closing-the-Loop Report.",
			blocks: [
				{
					type: "table",
					table: {
						path: "implementationRows",
						editable: true,
						columns: [
							{
								key: "ploAndCohort",
								label: "PLO / Cohort",
								readOnly: true,
								source: "↪ F28",
							},
							{
								key: "cqiActionPlanned",
								label: "CQI Action Planned (exact wording)",
								multiline: true,
								readOnly: true,
								source: "↪ F28",
							},
							{
								key: "namedOwner",
								label: "Named Owner",
								readOnly: true,
								source: "↪ F28",
							},
							{
								key: "implementationStatus",
								label: "Implementation Status",
								options: [
									"Fully Implemented",
									"Partially Implemented",
									"Not Yet Implemented",
								],
							},
							{
								key: "evidence",
								label: "Evidence of Implementation (date and form)",
								multiline: true,
							},
						],
						filedColumns: [
							{ key: "ploAndCohort", label: "PLO / Cohort" },
							{
								key: "cqiActionPlanned",
								label: "CQI Action Planned (exact F28 wording)",
							},
							{ key: "namedOwner", label: "Named Owner" },
							{ key: "implementationStatus", label: "Implementation Status" },
							{ key: "evidence", label: "Evidence (date and form)" },
						],
						emptyText: "No CQI implementation records filed",
					},
				},
			],
			signatures: [
				{
					role: "Prepared by (Dean / Program Chair)",
					nameKey: "signatures.deanOrProgramChair.name",
					designationKey: "signatures.deanOrProgramChair.designation",
					dateKey: "signatures.deanOrProgramChair.date",
				},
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
