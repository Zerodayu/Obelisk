/**
 * Class-record ingest atoms — shared upload/processing state.
 *
 * The polling loop itself stays in `ClassRecordUpload` (component-managed
 * interval with cleanup), but all domain state lives here so other parts of
 * the app (charts, dashboards) can react to a completed ingest — e.g. trigger
 * a refresh of the attainment atoms once the rollup endpoints exist.
 */

import { atom } from "jotai";

import type {
	ComputationRunDatum,
	UploadStatusDatum,
} from "@/components/charts/obe-sample-data";
import { api } from "@/lib/api-client";
import { atomWithAsyncData } from "@/lib/store/async-atom";
import { selectedClassSectionIdAtom } from "@/lib/store/atoms/academic";

// NOTE: the target class section moved to the global academic context
// (`atoms/academic.ts` — localStorage-backed, shared with the sidebar
// selector); re-exported here so ingest call-sites keep one import path.
export { selectedClassSectionIdAtom };

export type IngestStatus =
	| "idle"
	| "uploading"
	| "processing"
	// ETL finished, nothing persisted yet — the user picks Save or Re-upload.
	| "review"
	// The save call is writing the DB rows.
	| "saving"
	| "completed"
	| "failed";

export interface SectionComparisonResult {
	status: "match" | "mismatch" | "unverified";
	mismatches: string[];
	warnings: string[];
}

/** Mirrors the backend persistence summary returned on job completion. */
export interface PersistenceSummary {
	computationRunId: string;
	studentsProcessed: number;
	studentsCreated: number;
	cloAttainmentsCreated: number;
	atRiskFlagsCreated: number;
	atRiskStudentsCount?: number;
	atRiskFlagsCount?: number;
	cloMatchFailures: {
		cloCode: string;
		studentName: string;
		reason: string;
	}[];
	verification?: SectionComparisonResult;
	/** Soft F01 variances vs stored baseline — for Program Chair review/approval. */
	f01Variances?: F01Variance[];
	/** `CloToPloMap` rows upserted from `loaded.clo_plo_mapping`. */
	cloPloMapsUpserted?: number;
}

/**
 * Mirrors the backend `UploadPreview` on a `ready` job status — the read-only
 * summary shown before the user saves. Nothing is persisted at this point.
 */
export interface SetupCloMappingEntry {
	clo_code: string;
	plo_code: string;
	correlation_strength: number;
	blooms_level?: string | null;
	clo_statement?: string | null;
	target_pct?: number | null;
}

export interface SetupCloDefinition {
	clo_code: string;
	clo_statement?: string | null;
	blooms_level?: string | null;
	mapped_plos: string[];
	target_pct?: number | null;
}

/** Approved F01 row mirrored for the SETUP diff view. */
export interface SetupBaselineClo {
	cloCode: string;
	statement: string;
	bloomsLevel: string | null;
	targetPct: number | null;
	mappedPlos: string[];
}

export interface SetupAutomationSummary {
	detected_course_code?: string | null;
	detected_course_title?: string | null;
	detected_section?: string | null;
	detected_program?: string | null;
	detected_instructor_name?: string | null;
	clo_count: number;
	auto_mapped_plo_pairs_count: number;
}

/** Non-blocking `identity_warnings` — same Student ID, name variation across sheets. */
export interface IdentityWarning {
	student_id: string;
	direct_name: string;
	indirect_name: string;
	direct_row?: number;
	indirect_row?: number;
	warning_type?: string;
	message?: string;
}

/** One soft F01 variance vs stored Prisma baseline — for Program Chair review/approval. */
export type F01Variance =
	| { kind: "clo_added"; cloCode: string }
	| { kind: "clo_removed"; cloCode: string }
	| {
			kind: "clo_changed";
			cloCode: string;
			field: "clo_statement" | "blooms_level" | "target_pct";
			baseline: string | number | null;
			uploaded: string | number | null;
	  }
	| { kind: "mapping_added"; cloCode: string; ploCode: string }
	| { kind: "mapping_removed"; cloCode: string; ploCode: string };

export interface AutoPreviewResponse {
	status: string;
	received_records: number;
	students: number;
	rows: number;
	atRisk: number;
	atRiskStudentsCount?: number;
	atRiskFlagsCount?: number;
	cloAttainmentRatePct?: number;
	header: {
		course?: string | null;
		term?: string | null;
		instructor?: string | null;
		department?: string | null;
		thresholds?: number | null;
	};
	section: {
		code?: string | null;
		program?: string | null;
		raw?: string | null;
	} | null;
	section_extraction: string;
	setup: {
		course_code?: string | null;
		course_title?: string | null;
		term?: string | null;
		faculty_name?: string | null;
		program?: string | null;
	} | null;
	setup_clos: SetupCloDefinition[];
	clo_plo_mapping: SetupCloMappingEntry[];
	setup_automation_summary: SetupAutomationSummary | null;
	identity_warnings?: IdentityWarning[];
	f01Variances?: F01Variance[];
	baselineClos?: SetupBaselineClo[];
	matchedSection: {
		id: string;
		sectionCode: string;
		course: { id: string; code: string; title: string; programId: string };
		term: { id: string; schoolYear: string; semester: string };
	} | null;
}

export interface UploadPreview {
	verification: SectionComparisonResult;
	students: number;
	rows: number;
	atRisk: number;
	atRiskStudentsCount?: number;
	atRiskFlagsCount?: number;
	cloAttainmentRatePct?: number;
	/** CLO codes the course doesn't define yet — created on save. */
	newClos: { cloCode: string; rows: number }[];
	setup: {
		course_code?: string | null;
		course_title?: string | null;
		term?: string | null;
		faculty_name?: string | null;
		program?: string | null;
	} | null;
	setup_automation_summary?: SetupAutomationSummary | null;
	setup_clos?: SetupCloDefinition[] | null;
	clo_plo_mapping?: SetupCloMappingEntry[];
	identity_warnings?: IdentityWarning[];
	f01Variances?: F01Variance[];
	baselineClos?: SetupBaselineClo[];
}

/** Mirrors the backend `UploadRecord` JSON contract from `GET /ingest/history`. */
export interface UploadHistoryRecord {
	id: string;
	userId: string;
	classSectionId: string;
	filename: string;
	status: "queued" | "completed" | "failed" | "discarded";
	error: string | null;
	etlJobId: string | null;
	computationRunId: string | null;
	summary: PersistenceSummary | null;
	createdAt: string;
	updatedAt: string;
	classSection: {
		sectionCode: string;
		course: { code: string; title: string };
		term: { schoolYear: string; semester: string };
	} | null;
}

export const ingestStatusAtom = atom<IngestStatus>("idle");

export const ingestJobIdAtom = atom<string | null>(null);

/** NOTE: job's section lives in an atom so a remount cannot lose its binding. */
export const sectionAtUploadAtom = atom("");

export const persistenceSummaryAtom = atom<PersistenceSummary | null>(null);

export const ingestErrorAtom = atom<string | null>(null);

/** Pre-save summary of a `ready` job — null until the ETL finishes. */
export const ingestPreviewAtom = atom<UploadPreview | null>(null);

/** Reset transient state and mark the upload phase. */
export const startUploadAtom = atom(null, (_get, set) => {
	set(ingestStatusAtom, "uploading");
	set(ingestJobIdAtom, null);
	set(persistenceSummaryAtom, null);
	set(ingestPreviewAtom, null);
	set(ingestErrorAtom, null);
});

/** Persist the ETL job id and move to the polling phase. */
export const markProcessingAtom = atom(null, (_get, set, jobId: string) => {
	set(ingestJobIdAtom, jobId);
	set(ingestStatusAtom, "processing");
});

/** ETL finished without writing — hold the preview for the Save/Re-upload step. */
export const markReviewAtom = atom(
	null,
	(_get, set, preview: UploadPreview) => {
		set(ingestStatusAtom, "review");
		set(ingestPreviewAtom, preview);
	},
);

/** The save call is in flight — the reviewed job is being persisted. */
export const markSavingAtom = atom(null, (_get, set) => {
	set(ingestStatusAtom, "saving");
});

/** Record a successful (or empty) persistence result. */
export const completeIngestAtom = atom(
	null,
	(_get, set, summary: PersistenceSummary | null) => {
		set(ingestStatusAtom, "completed");
		set(persistenceSummaryAtom, summary);
	},
);

/** Record a processing failure. */
export const failIngestAtom = atom(null, (_get, set, error: string) => {
	set(ingestStatusAtom, "failed");
	set(ingestErrorAtom, error);
});

/** Back to a clean slate (used for retries / re-uploads). */
export const resetIngestAtom = atom(null, (_get, set) => {
	set(sectionAtUploadAtom, "");
	set(ingestJobIdAtom, null);
	set(ingestStatusAtom, "idle");
	set(persistenceSummaryAtom, null);
	set(ingestPreviewAtom, null);
	set(ingestErrorAtom, null);
});

/**
 * DB-backed upload history (`GET /ingest/history`): every upload attempt by the
 * signed-in user across devices, newest first, including failed ones. Records
 * are created server-side on each upload and updated on ETL completion.
 */
export const {
	dataAtom: uploadsHistoryDataAtom,
	stateAtom: uploadsHistoryStateAtom,
	refreshAtom: refreshUploadHistoryAtom,
} = atomWithAsyncData<UploadHistoryRecord[]>([], () =>
	api.get<UploadHistoryRecord[]>("/ingest/history"),
);

/**
 * Class-record upload status distribution, aggregated from the same
 * `GET /ingest/history` fetch as the history table. The route is role-gated to
 * capture roles (faculty / program_chair / system_admin) — other roles get a
 * 403, which leaves this atom on its empty seed and the donut on its empty
 * state.
 */
export const uploadStatusesDataAtom = atom<UploadStatusDatum[]>((get) => {
	const history = get(uploadsHistoryDataAtom);
	const counts = new Map<UploadStatusDatum["status"], number>();
	for (const record of history) {
		counts.set(record.status, (counts.get(record.status) ?? 0) + 1);
	}
	return [...counts]
		.filter(([, count]) => count > 0)
		.map(([status, count]) => ({ status, count }));
});

/** Refreshes the underlying `GET /ingest/history` fetch. */
export const refreshUploadStatusesAtom = refreshUploadHistoryAtom;

/**
 * 70/30 computation-run volume per term (`GET /ingest/computation-runs`).
 *
 * The backend gates this on class-record capture (faculty/program_chair/
 * system_admin) and unit-scopes it, so it 403s for the QA roles — the chart
 * only renders on the faculty dashboard for that reason.
 */
export const {
	dataAtom: computationRunsDataAtom,
	refreshAtom: refreshComputationRunsAtom,
} = atomWithAsyncData<ComputationRunDatum[]>([], (get, signal) => {
	// NOTE: the run-volume chart follows the picked section like the rest of
	// the dashboard; with none picked it stays unit-wide.
	const classSectionId = get(selectedClassSectionIdAtom).trim();
	return api
		.get<{ term: string; runCount: number; formulaVersion: string }[]>(
			"/ingest/computation-runs",
			{ signal, query: classSectionId ? { classSectionId } : undefined },
		)
		.then((rows) => rows.map((r) => ({ ...r })));
});
