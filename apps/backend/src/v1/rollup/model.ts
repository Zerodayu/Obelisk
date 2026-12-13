import type { CloLevel } from "@v1/car/compute";
import { t } from "elysia";

import type { CohortLine } from "./compute";

// --- Request schemas -------------------------------------------------------

export const CloSummaryParamsSchema = t.Object({
	classSectionId: t.String({
		description:
			"ClassSection whose stored attainment the CLO summary rolls up",
	}),
	computationRunId: t.Optional(
		t.String({
			description:
				"Specific ComputationRun to roll up (defaults to the section's latest)",
		}),
	),
});

export type CloSummaryParams = typeof CloSummaryParamsSchema.static;

export const PloSummaryParamsSchema = t.Object({
	programId: t.String({
		description: "Program whose PLO attainment to roll up",
	}),
	termId: t.String({
		description: "AcademicTerm (school year + semester) to consolidate",
	}),
	// NOTE: optional Report Scope filters; forwarded to python `/analytics/summary`.
	program_code: t.Optional(t.String()),
	course_code: t.Optional(t.String()),
	instructor_name: t.Optional(t.String()),
});

export type PloSummaryParams = typeof PloSummaryParamsSchema.static;

export const AnalyticsSummaryParamsSchema = t.Object({
	programId: t.String(),
	termId: t.String(),
	program_code: t.Optional(t.String()),
	course_code: t.Optional(t.String()),
	instructor_name: t.Optional(t.String()),
	// NOTE: exact filter by assigned faculty user; faculty are locked to self.
	instructorId: t.Optional(t.String()),
});

export type AnalyticsSummaryParams = typeof AnalyticsSummaryParamsSchema.static;

export const CohortParamsSchema = t.Object({
	programId: t.String({
		description:
			"Program whose longitudinal cohort CLO/PLO attainment to track",
	}),
	termId: t.Optional(
		t.String({
			description:
				"Optional term filter; defaults to every term with stored attainment",
		}),
	),
});

export type CohortParams = typeof CohortParamsSchema.static;

/** Per-cohort-line CQI follow-up annotations saved onto the tracking sheet. */
export const CohortAnnotationsSchema = t.Object({
	annotations: t.Array(
		t.Object({
			yearLevel: t.Union([t.Number(), t.Null()], {
				description: "Year-level cohort this annotation targets",
			}),
			termId: t.String(),
			cloCode: t.String(),
			cqiFlag: t.Optional(t.Boolean()),
			followUp: t.String({ description: "CQI follow-up note (may be empty)" }),
		}),
	),
});

export type CohortAnnotations = typeof CohortAnnotationsSchema.static;

export const RollupListQuerySchema = t.Object({
	programId: t.Optional(t.String()),
	termId: t.Optional(t.String()),
	classSectionId: t.Optional(t.String()),
});

export type RollupListQuery = typeof RollupListQuerySchema.static;

/** `GET /rollup/clo-attainment` — live per-CLO read for the dashboard chart. */
export const CloAttainmentQuerySchema = t.Object({
	classSectionId: t.Optional(
		t.String({
			description:
				"Class section to read (defaults to the unit's newest section with stored attainment)",
		}),
	),
});

export type CloAttainmentQuery = typeof CloAttainmentQuerySchema.static;

/** `GET /rollup/score-bands` — optional section scope for section-bound screens. */
export const ScoreBandsQuerySchema = t.Object({
	classSectionId: t.Optional(
		t.String({
			description: "Class section to count (defaults to the whole unit)",
		}),
	),
});

export const CohortStudentsQuerySchema = t.Object({
	programId: t.String({
		description: "Program whose per-student CLO/PLO attainment to list",
	}),
	termId: t.Optional(
		t.String({
			description:
				"Optional term filter; defaults to the latest term with data",
		}),
	),
	classSectionId: t.Optional(
		t.String({
			description:
				"Optional class section scope; narrows rows to that section's students",
		}),
	),
});

export type CohortStudentsQuery = typeof CohortStudentsQuerySchema.static;

// --- Assembled payload types (returned by generate/get) --------------------

export type CloSummaryRow = {
	cloCode: string;
	cloDescription: string;
	ploCode: string | null;
	ploDescription: string | null;
	count: number;
	belowCount: number;
	examPct: number | null;
	atPct: number | null;
	tlaPct: number | null;
	outputPct: number | null;
	weightedAvgPct: number;
	/** CLO Attainment Rate (% of Students Meeting >=70% Target) for this CLO. */
	cloAttainmentRatePct: number;
	level: CloLevel;
	status: "MET" | "NOT MET";
};

export type CloSectionSummary = {
	averagePct: number | null;
	level: CloLevel | null;
	belowCount: number;
	totalCount: number;
	/** Mean CLO Attainment Rate (% of Students Meeting >=70% Target) across CLOs. */
	cloAttainmentRatePct: number | null;
	/** Distinct students with at least one AtRiskFlag in this ComputationRun. */
	atRiskStudentsCount: number;
	/** Total AtRiskFlag rows generated in this ComputationRun. */
	atRiskFlagsCount: number;
};

/** Live per-CLO attainment for a section's newest computation run (no submission needed). */
export type CloAttainmentPayload = {
	classSectionId: string | null;
	computationRunId: string | null;
	rows: CloSummaryRow[];
	summary: CloSectionSummary | null;
};

export type CloSummaryPayload = {
	classSectionId: string;
	computationRunId: string;
	formSubmissionId: string | null;
	generatedAt: string;
	course: { code: string; title: string };
	sectionCode: string;
	program: { code: string; name: string };
	term: { schoolYear: string; semester: string };
	summary: CloSectionSummary;
	rows: CloSummaryRow[];
};

export type PloSummaryRow = {
	ploCode: string;
	ploDescription: string;
	targetAttainmentPct: number;
	attainedPct: number;
	achieved: boolean;
	studentsBelowTargetCount: number;
	completenessPct: number;
	/** CLO Attainment Rate (% of Students Meeting >=70% Target) among mapped CLOs. */
	cloAttainmentRatePct: number | null;
	rule3Met: boolean;
	mappedClos: {
		cloCode: string;
		meanAttainmentPct: number;
		rule1Met: boolean;
	}[];
};

export type PloSummaryPayload = {
	programId: string;
	termId: string;
	computationRunId: string;
	formSubmissionId: string | null;
	generatedAt: string;
	program: { code: string; name: string };
	term: { schoolYear: string; semester: string };
	feed: { sections: number; fed: number };
	summary: {
		averagePct: number | null;
		belowCount: number;
		/** CLO Attainment Rate (% of Students Meeting >=70% Target). */
		cloAttainmentRatePct: number | null;
	};
	plos: PloSummaryRow[];
};

export type CohortPayload = {
	programId: string;
	formSubmissionId: string | null;
	generatedAt: string;
	program: { code: string; name: string };
	lines: CohortLine[];
	annotations: CohortAnnotations["annotations"];
	plos: {
		termId: string;
		ploCode: string;
		ploDescription: string;
		attainmentPct: number;
		achieved: boolean;
	}[];
};

export type CohortStudentRow = {
	studentId: string;
	studentName: string;
	studentNumber: string;
	yearLevel: number | null;
	cloScores: Record<string, number>;
	ploScores: Record<string, number>;
	status: "MET" | "NOT MET";
	/** Sections (within this payload's scope) the student has attainments in — backs the Section filter. */
	sectionIds: string[];
};

export type CohortStudentsPayload = {
	programId: string;
	termId: string | null;
	program: { code: string; name: string };
	term: { schoolYear: string; semester: string } | null;
	cloCodes: string[];
	ploCodes: string[];
	/** Section catalog for this payload's scope — filter options for the Section filter. */
	sections: { id: string; label: string }[];
	students: CohortStudentRow[];
};

export type RollupSubmissionListItem = {
	id: string;
	status: string;
	currentApproverRole: string | null;
	createdAt: Date;
	updatedAt: Date;
	classSection: {
		sectionCode: string;
		course: { code: string; title: string };
	} | null;
	program: { code: string; name: string } | null;
	term: { schoolYear: string; semester: string };
};
