import { t } from "elysia";

/** Optional term filter; omitted = newest term with persisted attainment. */
export const CqiInstitutionalQuerySchema = t.Object({
	termId: t.Optional(
		t.String({
			description:
				"AcademicTerm to report on; defaults to the newest term with stored attainment",
		}),
	),
	programId: t.Optional(
		t.String({
			description:
				"Optional program to scope the report to (e.g. one degree program); defaults to institution-wide",
		}),
	),
	// NOTE: Report Scope filters; forwarded to python `/analytics/cqi-narrative`.
	program_code: t.Optional(t.String()),
	course_code: t.Optional(t.String()),
	instructor_name: t.Optional(t.String()),
});

export type CqiInstitutionalQuery = typeof CqiInstitutionalQuerySchema.static;

export const CqiNarrativeReviewSchema = t.Object({
	status: t.Enum({
		// NOTE: mirrors Prisma RecommendationStatus; "acknowledged" = approved.
		acknowledged: "acknowledged",
		dismissed: "dismissed",
	}),
});

export type CqiNarrativeReview = typeof CqiNarrativeReviewSchema.static;

export const ScopedNarrativeRequestSchema = t.Object({
	termId: t.String({
		minLength: 1,
		description: "AcademicTerm ID to generate the scoped narrative for.",
	}),
	programId: t.Optional(
		t.String({
			description:
				"Program ID (required for program_chair, dean, and aqau; optional for vpaa/system_admin).",
		}),
	),
	courseId: t.Optional(
		t.String({
			description: "Optional course ID filter within the authorized scope.",
		}),
	),
	classSectionId: t.Optional(
		t.String({
			description:
				"ClassSection ID (required for faculty; optional drilldown for program_chair/dean/aqau/vpaa).",
		}),
	),
	instructorId: t.Optional(
		t.String({
			description:
				"Optional instructor user ID filter (faculty is locked to self).",
		}),
	),
});

export type ScopedNarrativeRequest = typeof ScopedNarrativeRequestSchema.static;

export type ScopedNarrativeDto = {
	status: "ok" | "error" | "narrative_unavailable";
	scopeLevel: "section" | "program" | "institution";
	scopeLabel: string;
	narrative: {
		generatedAt: string;
		humanReviewRequired: true;
		summary: string | null;
		recommendations: import("@lib/ingest/ingest-client").CqiNarrativeRecommendation[];
		pattern: { description: string; evidenceFactIds: string[] } | null;
		factors: {
			hypothesis: string;
			rootCauseCategory: string;
			evidenceFactIds: string[];
			status: "pending_program_chair_confirmation";
		}[];
		dataLimitations: string[];
		missingSections: string[];
		provenance: Record<string, unknown> | null;
	} | null;
	error: string | null;
	reason: string | null;
};

/** Report-scope rows the frontend renders; kept loose so the page can evolve. */
export type CqiInstitutionalReport = {
	termId: string;
	term: { schoolYear: string; semester: string };
	priorTerm: { id: string; schoolYear: string; semester: string } | null;
	generatedAt: string;
	scope: {
		programs: { code: string; name: string }[];
		sections: number;
		courses: number;
		enrolledCount: number;
		assessedCount: number;
		computationRunIds: string[];
		computationRuns: { id: string; scope: string; runAt: string }[];
		thresholds: {
			floorPct: number;
			targetSource: string;
			targetForm: { id: string; createdAt: string } | null;
		};
	};
	completeness: {
		snapshotRecords: number;
		incompleteRecords: number;
		completenessPct: number | null;
		missingIndirectRecords: number;
		missingTargets: string[];
		missingSections: string[];
	};
	programSummaries: {
		programCode: string;
		programName: string;
		atRiskCount: number;
		assessedCount: number;
		totalStudents: number;
	}[];
	statistics: import("./cqi-institutional.compute").PerformanceStats;
	outcomes: import("./cqi-institutional.compute").OutcomeRow[];
	alignment: {
		mappings: {
			programCode: string;
			courseCode: string;
			cloCode: string;
			ploCode: string;
			weight: number | null;
			stage: string | null;
		}[];
		unmappedClos: {
			programCode: string;
			courseCode: string;
			cloCode: string;
		}[];
		unmappedPlos: { programCode: string; ploCode: string }[];
	};
	priorComparisons: import("./cqi-institutional.compute").PriorComparison[];
	findings: {
		strengths: import("./cqi-institutional.compute").Finding[];
		weaknesses: import("./cqi-institutional.compute").Finding[];
		hypotheses: {
			hypothesis: string;
			rootCauseCategory: string;
			evidenceFactIds: string[];
			status: "pending_program_chair_confirmation";
		}[];
	};
	previousCqi: import("./cqi-institutional.compute").CqiEffectivenessRow[];
	nextCycle: import("./cqi-institutional.compute").NextCyclePriorities;
	narrative: {
		id: string;
		status: string;
		generatedAt: string;
		summary: string | null;
		recommendations: import("@lib/ingest/ingest-client").CqiNarrativeRecommendation[];
		pattern: { description: string; evidenceFactIds: string[] } | null;
		/** AI hypotheses; promoted into `findings.hypotheses` by `getReport`. */
		factors: {
			hypothesis: string;
			rootCauseCategory: string;
			evidenceFactIds: string[];
			status: "pending_program_chair_confirmation";
		}[];
		dataLimitations: string[];
		missingSections: string[];
		provenance: Record<string, unknown> | null;
	} | null;
};
