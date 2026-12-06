/**
 * Governance dataset atoms (institutional oversight / QA charts).
 *
 * `approvalFlowDataAtom`, `formStatusCountsAtom` and `atRiskDataAtom` are
 * derived from live backend reads (`GET /forms?scope=visible` and
 * `GET /atrisk/flags`), so they reflect real database counts for every
 * submission the session user's approval chain entitles them to — own + the
 * forms that must reach their role (faculty sees only its own, vpaa/
 * system_admin see everything), never another user's rows for a role that has
 * no claim on them. The audit trail reads the real `GET /audit/logs`
 * (scoped server-side to the caller), and `auditActivityDataAtom` is derived
 * from it. The at-risk, composition, and cluster-status charts read their own
 * endpoints (`GET /atrisk/flags`, `GET /archives/*`).
 *
 * The user-role and export-format aggregates are **platform-wide by design**
 * (not unit-scoped) and are therefore admin-gated (`viewPlatformStats`) — a
 * non-admin caller's fetch 403s, which `atomWithAsyncData` keeps non-ready so
 * the chart shows its empty state rather than an error surface.
 */

import { atom } from "jotai";

import type {
	ApprovalFlowDatum,
	AtRiskDatum,
	AuditActivityDatum,
	ClusterCompositionDatum,
	ClusterStatusDatum,
	ExportFormatDatum,
	FormTypeStageDatum,
	RecommendationStatusDatum,
	UserRoleDatum,
} from "@/components/charts/obe-sample-data";
import { api } from "@/lib/api-client";
import type { UserRole } from "@/lib/roles";
import { atomWithAsyncData } from "@/lib/store/async-atom";
import { selectedClassSectionIdAtom } from "@/lib/store/atoms/academic";
import {
	formStatusCountsAtom,
	formSubmissionsDataAtom,
	refreshFormSubmissionsAtom,
} from "@/lib/store/atoms/forms";

export { formStatusCountsAtom };

/**
 * Approval-chain decisions per role, aggregated from the `approvalSteps` of
 * every submission the caller's chain entitles them to (own + forms whose
 * server-derived chain contains their role). Shares the `GET /forms?scope=visible`
 * fetch with the status donut — so a role that sits in no chain (faculty)
 * counts only its own submissions, while vpaa/system_admin count everything.
 * The live step-by-step queue is `/approvals` (`scope=pending`).
 */
export const approvalFlowDataAtom = atom<ApprovalFlowDatum[]>((get) => {
	const counts = new Map<
		string,
		{ pending: number; approved: number; returned: number }
	>();
	for (const submission of get(formSubmissionsDataAtom)) {
		for (const step of submission.approvalSteps ?? []) {
			const bucket = counts.get(step.approverRole) ?? {
				pending: 0,
				approved: 0,
				returned: 0,
			};
			bucket[step.decision] += 1;
			counts.set(step.approverRole, bucket);
		}
	}
	return [...counts].map(([approverRole, bucket]) => ({
		approverRole,
		...bucket,
	}));
});

/** Refreshes the underlying `GET /forms` fetch that feeds the derivation. */
export const refreshApprovalFlowAtom = refreshFormSubmissionsAtom;

/** Full `GET /atrisk/flags` row — reason for the watchlist, student + CLO context for breakdowns. */
interface AtRiskFlagDto {
	id?: string;
	reason: string;
	student: {
		id: string;
		studentNumber?: string | null;
		firstName?: string | null;
		lastName?: string | null;
	};
	cloAttainment?: {
		compositeScorePct?: number | null;
		clo?: { code?: string | null } | null;
	} | null;
}

export interface AtRiskStudentFlagItem {
	cloCode: string;
	scorePct: number | null;
	reason: string;
}

export interface AtRiskStudentDetail {
	studentId: string;
	studentNumber: string;
	studentName: string;
	flags: AtRiskStudentFlagItem[];
}

function parseCloFromReason(reason: string): string {
	const match = reason.match(/CLO\s*\d+/i);
	return match ? match[0].replace(/\s+/g, "").toUpperCase() : "CLO";
}

function parseScoreFromReason(reason: string): number | null {
	const match = reason.match(/(\d+(?:\.\d+)?)\s*%/);
	return match ? Number.parseFloat(match[1]) : null;
}

// NOTE: one shared fetch backs both at-risk charts. The watchlist groups flags
// by reason; the students-vs-at-risk donut counts distinct students. Fetching
// the (uncached) flag list twice per load doubled the query for no reason.
const atRiskFlagsBundle = atomWithAsyncData<AtRiskFlagDto[]>(
	[],
	(get, signal) => {
		// NOTE: the picked section scopes the watchlist; the atom re-fetches when it changes.
		const classSectionId = get(selectedClassSectionIdAtom);
		const query = classSectionId
			? `?classSectionId=${encodeURIComponent(classSectionId)}`
			: "";
		return api.get<AtRiskFlagDto[]>(`/atrisk/flags${query}`, { signal });
	},
);

/** At-risk watchlist grouped by `AtRiskFlag.reason` (counts flags, not students). */
export const atRiskDataAtom = atom<AtRiskDatum[]>((get) => {
	const flags = get(atRiskFlagsBundle.dataAtom);
	const counts = new Map<string, number>();
	for (const flag of flags) {
		counts.set(flag.reason, (counts.get(flag.reason) ?? 0) + 1);
	}
	return [...counts].map(([reason, count]) => ({
		reason,
		studentCount: count,
	}));
});

/** Per-student breakdown of below-70% CLO flags for the watchlist expander. */
export const atRiskStudentDetailsAtom = atom<AtRiskStudentDetail[]>((get) => {
	const flags = get(atRiskFlagsBundle.dataAtom);
	const byStudent = new Map<string, AtRiskStudentDetail>();

	for (const flag of flags) {
		const studentId = flag.student.id;
		const fullName = [flag.student.firstName, flag.student.lastName]
			.filter(Boolean)
			.join(" ")
			.trim();
		const entry = byStudent.get(studentId) ?? {
			studentId,
			studentNumber: flag.student.studentNumber?.trim() || studentId,
			studentName: fullName || flag.student.studentNumber?.trim() || "Student",
			flags: [],
		};

		const cloCode =
			flag.cloAttainment?.clo?.code?.trim() || parseCloFromReason(flag.reason);
		const rawScore = flag.cloAttainment?.compositeScorePct;
		const scorePct =
			rawScore != null ? Number(rawScore) : parseScoreFromReason(flag.reason);

		entry.flags.push({
			cloCode,
			scorePct: Number.isFinite(scorePct) ? scorePct : null,
			reason: flag.reason,
		});
		byStudent.set(studentId, entry);
	}

	return [...byStudent.values()]
		.map((entry) => ({
			...entry,
			flags: [...entry.flags].sort((a, b) =>
				a.cloCode.localeCompare(b.cloCode),
			),
		}))
		.sort(
			(a, b) =>
				b.flags.length - a.flags.length ||
				a.studentName.localeCompare(b.studentName),
		);
});
export const atRiskStateAtom = atRiskFlagsBundle.stateAtom;
export const refreshAtRiskAtom = atRiskFlagsBundle.refreshAtom;

/** `GET /academic/students/year-levels` row. */
interface StudentYearLevelDto {
	yearLevel: number | null;
	studentCount: number;
}

/** Total students vs at-risk students, both unit-scoped. */
export interface StudentsVsAtRisk {
	total: number;
	atRisk: number;
}

/**
 * Total vs at-risk students. Reads the shared flag list (distinct `student.id`
 * → at-risk) plus `GET /academic/students/year-levels` (summed → total).
 */
export const {
	dataAtom: studentsVsAtRiskAtom,
	stateAtom: studentsVsAtRiskStateAtom,
	refreshAtom: refreshStudentsVsAtRiskAtom,
} = atomWithAsyncData<StudentsVsAtRisk>(
	{ total: 0, atRisk: 0 },
	async (get, signal) => {
		const flags = get(atRiskFlagsBundle.dataAtom);
		// NOTE: same section denominator as the flags — a unit-wide total
		// against section-scoped flags would mix two populations.
		const classSectionId = get(selectedClassSectionIdAtom).trim();
		const yearLevels = await api.get<StudentYearLevelDto[]>(
			"/academic/students/year-levels",
			{ signal, query: classSectionId ? { classSectionId } : undefined },
		);
		const total = yearLevels.reduce((sum, row) => sum + row.studentCount, 0);
		const atRisk = new Set(flags.map((f) => f.student.id)).size;
		return { total, atRisk };
	},
);

/** Actor snapshot joined at read time from `user` (`GET /audit/logs`). */
export interface AuditActor {
	id: string;
	name: string;
	email: string;
	/** The user's CURRENT role — audit rows do not snapshot it at write time. */
	role: string | null;
}

/** One `AuditLog` row as served by `GET /audit/logs`. */
export interface AuditLogEntry {
	id: string;
	action: string;
	moduleAffected: string;
	targetRecordId: string | null;
	details: unknown;
	createdAt: string;
	/** `null` when the actor's user row was deleted (`userId` SET NULL). */
	actor: AuditActor | null;
}

/** Scoped page from `GET /audit/logs`: `all` for vpaa/system_admin, else `self`. */
export interface AuditLogPage {
	entries: AuditLogEntry[];
	viewer: { scope: "all" | "self" };
	hasMore: boolean;
}

const EMPTY_AUDIT_PAGE: AuditLogPage = {
	entries: [],
	viewer: { scope: "self" },
	hasMore: false,
};

/**
 * The caller's audit trail — server-scoped: vpaa/system_admin get every
 * role's rows (the full waterfall), everyone else gets only their own.
 * NOTE: deliberately uncached upstream (freshness + per-user scope).
 */
export const {
	dataAtom: auditLogsDataAtom,
	stateAtom: auditLogsStateAtom,
	refreshAtom: refreshAuditActivityAtom,
} = atomWithAsyncData<AuditLogPage>(EMPTY_AUDIT_PAGE, (_get, signal) =>
	api.get<AuditLogPage>("/audit/logs", { signal }),
);

/** Audit-trail activity grouped by module (`AuditLog.moduleAffected`). */
export const auditActivityDataAtom = atom<AuditActivityDatum[]>((get) => {
	const counts = new Map<string, number>();
	for (const entry of get(auditLogsDataAtom).entries) {
		counts.set(
			entry.moduleAffected,
			(counts.get(entry.moduleAffected) ?? 0) + 1,
		);
	}
	return [...counts].map(([module, count]) => ({ module, count }));
});

/** One status bucket from `GET /ai/recommendations/status-counts`. */
interface RecommendationStatusDto {
	status: string;
	count: number;
}

/**
 * AI recommendation review statuses.
 *
 * The backend route is unit-scoped exactly like `/recommendation/latest`, and
 * `generate()` stores institution-wide rows (`programId = null`) — so a
 * scoped faculty/chair/dean caller gets zero buckets and the donut renders
 * its empty state, matching the "latest is null for them" behaviour.
 */
export const {
	dataAtom: recommendationsDataAtom,
	refreshAtom: refreshRecommendationsAtom,
} = atomWithAsyncData<RecommendationStatusDatum[]>([], (_get, signal) =>
	api
		.get<RecommendationStatusDto[]>("/ai/recommendations/status-counts", {
			signal,
		})
		.then((rows) =>
			rows.map((r) => ({
				status: r.status as RecommendationStatusDatum["status"],
				count: r.count,
			})),
		),
);

/**
 * Graduation-cluster composition by archived student status
 * (`GET /archives/composition`).
 *
 * The backend counts `GraduationClusterEntry` rows — the record that survives
 * the compile-time purge — not the live `Student` rows a cluster points at.
 * So an empty donut means "no cluster has been compiled yet", which is the
 * accurate state for a deployment that has not run the archival pipeline.
 */
export const {
	dataAtom: clusterCompositionDataAtom,
	refreshAtom: refreshClusterCompositionAtom,
} = atomWithAsyncData<ClusterCompositionDatum[]>([], (_get, signal) =>
	api
		.get<{ status: string; studentCount: number }[]>("/archives/composition", {
			signal,
		})
		.then((rows) => rows.map((r) => ({ ...r }))),
);

// TODO(exports): `ReportExport` is never queried by a route.
/** Report exports by format (`ReportExport.format`). */
export const {
	dataAtom: exportFormatsDataAtom,
	refreshAtom: refreshExportFormatsAtom,
} = atomWithAsyncData<ExportFormatDatum[]>([], (_get, signal) =>
	api
		.get<{ format: string; count: number }[]>("/reports/exports", { signal })
		.then((rows) =>
			rows.map((r) => ({
				format: r.format as ExportFormatDatum["format"],
				count: r.count,
			})),
		),
);

/** One `FormType` row from `GET /forms/types`. */
interface FormTypeDto {
	pdcaStage: string;
}

/** Form-type catalog by PDCA stage (`FormType.pdcaStage`). */
export const {
	dataAtom: formTypeStagesDataAtom,
	refreshAtom: refreshFormTypeStagesAtom,
} = atomWithAsyncData<FormTypeStageDatum[]>([], (_get, signal) =>
	api.get<FormTypeDto[]>("/forms/types", { signal }).then((types) => {
		const counts = new Map<string, number>();
		for (const type of types) {
			counts.set(type.pdcaStage, (counts.get(type.pdcaStage) ?? 0) + 1);
		}
		return [...counts].map(([stage, formTypeCount]) => ({
			stage: stage as FormTypeStageDatum["stage"],
			formTypeCount,
		}));
	}),
);

// TODO(user-roles): `GET /auth/role-requests` is admin-only and filtered by
// request status, so it cannot seed a platform-wide role distribution.

/** One role bucket from `GET /auth/users/role-counts`. */
interface UserRoleDto {
	role: string;
	userCount: number;
}

/**
 * Platform users by role.
 *
 * Admin-only and platform-wide by design (an institution-level statistic),
 * so a non-admin caller gets a 403 — `atomWithAsyncData` keeps the
 * atom non-ready and the chart shows its empty state rather than an error.
 */
export const {
	dataAtom: userRolesDataAtom,
	refreshAtom: refreshUserRolesAtom,
} = atomWithAsyncData<UserRoleDatum[]>([], (_get, signal) =>
	api.get<UserRoleDto[]>("/auth/users/role-counts", { signal }).then((rows) =>
		rows.map((r) => ({
			role: r.role as UserRoleDatum["role"],
			userCount: r.userCount,
		})),
	),
);

/**
 * Platform users (`GET /auth/users`) — the system-admin users table's rows.
 *
 * Admin-only and platform-wide by design, so a non-admin caller gets a 403 —
 * `atomWithAsyncData` keeps the atom non-ready and the table renders its empty
 * state rather than an error surface. The table pages the whole list
 * client-side.
 */
export const {
	dataAtom: platformUsersDataAtom,
	stateAtom: platformUsersStateAtom,
	refreshAtom: refreshPlatformUsersAtom,
} = atomWithAsyncData<PlatformUserRecord[]>([], (_get, signal) =>
	api.get<PlatformUserRecord[]>("/auth/users", { signal }),
);

/** One row of `GET /auth/users` as the users table renders it. */
export interface PlatformUserRecord {
	id: string;
	name: string;
	email: string;
	role: UserRole;
	requestedRole: UserRole | null;
	roleRequestStatus: "none" | "pending" | "approved" | "denied";
	employeeId: string | null;
	isActive: boolean;
	createdAt: string;
	program: { id: string; name: string; code: string } | null;
	department: { id: string; name: string; code: string } | null;
}

/**
 * Graduation-cluster lifecycle statuses (`GET /archives/status-counts`).
 *
 * Unit-scoped, so a scoped caller sees only its own program's/department's
 * clusters rather than the institution's.
 */
export const {
	dataAtom: clusterStatusesDataAtom,
	refreshAtom: refreshClusterStatusesAtom,
} = atomWithAsyncData<ClusterStatusDatum[]>([], (_get, signal) =>
	api
		.get<{ status: string; clusterCount: number }[]>(
			"/archives/status-counts",
			{ signal },
		)
		.then((rows) =>
			rows.map((r) => ({
				status: r.status as ClusterStatusDatum["status"],
				clusterCount: r.clusterCount,
			})),
		),
);

/** One row of `GET /archives` as the cluster table renders it. */
export interface ClusterListRecord {
	id: string;
	label: string;
	status: "open" | "compiling" | "archived";
	studentCount: number;
	confirmedAt: string | null;
	compiledAt: string | null;
	archivedAt: string | null;
	program: { id: string; code: string; name: string };
	graduationTerm: { id: string; schoolYear: string; semester: string };
}

/** `GET /archives` — the graduation-cluster list, unit-scoped server-side. */
export const { dataAtom: clustersDataAtom, refreshAtom: refreshClustersAtom } =
	atomWithAsyncData<ClusterListRecord[]>([], (_get, signal) =>
		api.get<ClusterListRecord[]>("/archives", { signal }),
	);
