/**
 * Role-access vocabulary — the frontend's single source of truth for
 * role → feature and role → form visibility. Pure data (**no imports**) so
 * server components, client components, and the backend drift-guard test
 * (`backend/test/unit/role-access-sync.test.ts`) can all import it.
 *
 * The BACKEND is authoritative for enforcement ("client hides/navigates,
 * backend enforces"). This file mirrors:
 * - `backend/lib/role-access.ts` — `FEATURE_ACCESS`
 * - `backend/lib/forms/approval-routes.ts` — `APPROVAL_ROUTES` → `FORM_ACCESS`
 *
 * Change a role's access there first, then here — the sync test fails CI if
 * the two sides ever diverge.
 */

/** Role values. Match `UserRole` exactly (backend enum in `01-enums.prisma`). */
export const USER_ROLES = [
	"user",
	"faculty",
	"program_chair",
	"dean",
	"aqau",
	"vpaa",
	"system_admin",
] as const;

export type UserRole = (typeof USER_ROLES)[number];

/**
 * Feature → effective allow-list. Mirrors `FEATURE_ACCESS` in
 * `backend/lib/role-access.ts`: `system_admin` is included wherever it holds
 * a bypass; `managePlos` has none (dean-only by institutional rule).
 */
export const FEATURE_ACCESS = {
	/** Class-record capture: upload, roster edit/re-import, history, job status. */
	captureClassRecords: ["faculty", "program_chair", "system_admin"],
	/** Archive an approved submission (the Archive action). */
	archive: ["vpaa", "system_admin"],
	/** Open the graduation-cluster archive browse screens (read-only). */
	viewArchives: ["aqau", "vpaa", "system_admin"],
	/** Sit on the approval inbox / decide an approval step. */
	approveForms: ["program_chair", "dean", "aqau", "vpaa", "system_admin"],
	/**
	 * Manage PLO entities (`/plo-management`) — program chair proposes, dean
	 * approves (and may author directly). No admin bypass.
	 */
	managePlos: ["program_chair", "dean"],
	/** List/approve/deny role requests. */
	manageRoleRequests: ["system_admin"],
	/** Create the institution's reference data — departments and programs. */
	manageReferenceData: ["system_admin"],
	/**
	 * Create class sections (and their course/CLOs) — faculty/chair only for
	 * their own program, system_admin for any. Mirrors the backend gate.
	 */
	manageClassSections: ["faculty", "program_chair", "system_admin"],
	/** Create/edit/delete CLO entities (code + description) — capture roles. */
	manageClos: ["faculty", "program_chair", "system_admin"],
	/** Create a user account and grant it a role (admin-provisioned accounts). */
	manageUsers: ["system_admin"],
	/** Confirm a graduation cluster for compile. */
	confirmClusterCompile: ["aqau", "system_admin"],
	/**
	 * Trigger an AI CQI recommendation (`POST /ai/recommendation/generate` →
	 * python-server `/analytics/institutional-summary`, which runs an LLM
	 * call — INTEGRATION.md mandates the webapp enforce VPAA here).
	 * Viewing the latest persisted recommendation stays open to every role.
	 */
	generateAiInsights: ["vpaa", "system_admin"],
	/**
	 * Open the AI Insights page (`/ai-insights`) and read its at-risk-by-program
	 * table (`GET /atrisk/flags`). UI gate — the recommendation read endpoint
	 * stays open and unit-scoped; dean and below are out because the table
	 * names students.
	 */
	viewAiInsights: ["aqau", "vpaa", "system_admin"],
	/**
	 * Read the assembled CQI institutional report (aggregate attainment, no
	 * student names). Kept separate from `viewAiInsights`, which also unlocks
	 * the at-risk table that names students.
	 */
	viewCqiInstitutionalReport: ["aqau", "vpaa", "system_admin"],
	/**
	 * Read every user's audit trail (`GET /audit/logs` full waterfall).
	 * Self-scoped reads (own entries only) stay open to every role.
	 */
	viewAllAuditLogs: ["vpaa", "system_admin"],
	/**
	 * Read platform-wide data that is scoped to no unit — the platform user
	 * list (`GET /auth/users`), the user role distribution
	 * (`GET /auth/users/role-counts`), and the report-export format counts
	 * (`GET /reports/exports`). Institution-level data, so admin-only rather
	 * than open to every role like a unit-scoped read.
	 */
	viewPlatformStats: ["system_admin"],
} as const satisfies Record<string, readonly UserRole[]>;

export type FeatureKey = keyof typeof FEATURE_ACCESS;

// --- Role groups (frontend-only convenience sets) ----------------------------

/** Every role value. */
export const ALL_ROLES: readonly UserRole[] = USER_ROLES;
/** Accept-list for anything any logged-in role may open. */
export const ANY_AUTHENTICATED_ROLES: readonly UserRole[] = USER_ROLES;
export const ADMIN_ROLES: readonly UserRole[] = [
	"system_admin",
	"vpaa",
	"aqau",
];
export const QA_ROLES: readonly UserRole[] = ["aqau", "vpaa", "system_admin"];
export const ACADEMIC_ROLES: readonly UserRole[] = [
	"faculty",
	"program_chair",
	"dean",
];

// Feature allow-lists (derived from FEATURE_ACCESS — single definition) ---

/** Class-record capture (upload/roster/history): same as `captureClassRecords`. */
export const CLASS_RECORD_ROLES: readonly UserRole[] =
	FEATURE_ACCESS.captureClassRecords;
/**
 * Who may open the **class-record upload screen** (`/forms/clo-raw-data`) —
 * the whole screen, upload panel included.
 *
 * NOTE: deliberately **not** a `FEATURE_ACCESS` entry: this is a
 * frontend-only *rendering* gate (the backend keeps the broader
 * `captureClassRecords` allow-list for its reads), so it must stay outside
 * the mirrored maps that `backend/test/unit/role-access-sync.test.ts`
 * compares. Capture is faculty's job; `system_admin` keeps its usual bypass.
 */
export const CLASS_RECORD_SCREEN_ROLES: readonly UserRole[] = [
	"faculty",
	"system_admin",
];
/** Archive an approved submission **and** open `/archives`. */
export const ARCHIVE_ROLES: readonly UserRole[] = FEATURE_ACCESS.archive;
/** Open `/archives` read-only — VPAA/admin plus the AQAU cluster confirmer. */
export const ARCHIVE_VIEW_ROLES: readonly UserRole[] =
	FEATURE_ACCESS.viewArchives;
/**
 * May sit on an approval step (`ApproverRole`) or open `/approvals` — the
 * canonical chain plus the `system_admin` override. Broader than
 * `ARCHIVE_ROLES`: approvers review a submission long before it is archived.
 */
export const APPROVER_ROLES: readonly UserRole[] = FEATURE_ACCESS.approveForms;
/** PLO-management screen (`/plo-management`) — chair proposes, dean approves. */
export const PLO_MANAGEMENT_ROLES: readonly UserRole[] =
	FEATURE_ACCESS.managePlos;
/** CLO entity management (`/clo-management`) — faculty/chair/admin. */
export const CLO_MANAGEMENT_ROLES: readonly UserRole[] =
	FEATURE_ACCESS.manageClos;

export interface FormAccessRoute {
	/**
	 * Roles allowed to prepare/submit this form. Never contains `vpaa` — the
	 * top role only reviews (final approval), generates the AI report, and
	 * archives.
	 */
	preparers: readonly UserRole[];
	/**
	 * Ordered digital approval chain. Empty means the form files directly;
	 * offline sign-offs remain in the manual layout.
	 */
	chain: readonly UserRole[];
	/** Roles that receive a filed copy but never decide an approval step. */
	filers?: readonly UserRole[];
}

/**
 * Per-form access, keyed by stable `FormType.code` — mirror of
 * `APPROVAL_ROUTES` in `backend/lib/forms/approval-routes.ts` (49 codes:
 * 41 manual forms + 8 operational/tool/supporting workflows).
 * Who may **open** a form screen = `formRoles(code)` below (preparers ∪
 * chain ∪ system_admin).
 */
export const FORM_ACCESS: Record<string, FormAccessRoute> = {
	// --- PLAN-phase setup ---
	plo_management: {
		preparers: ["program_chair", "dean"],
		chain: ["dean"],
	},
	curriculum_map: {
		preparers: ["program_chair", "faculty"],
		chain: [],
		filers: ["aqau"],
	},
	portfolio_roadmap: {
		preparers: ["program_chair", "faculty"],
		chain: ["dean"],
		filers: ["aqau"],
	},
	assessment_calendar: {
		preparers: ["program_chair"],
		chain: ["dean"],
		filers: ["aqau"],
	},
	target_setting_matrix: {
		preparers: ["program_chair", "dean"],
		chain: ["aqau", "vpaa"],
	},
	stakeholder_consultation: {
		preparers: ["program_chair", "faculty", "dean"],
		chain: ["program_chair", "dean", "aqau", "vpaa"],
	},
	assessment_budget: {
		preparers: ["dean"],
		chain: ["vpaa"],
	},

	// --- DO / data capture ---
	clo_raw_data: {
		preparers: ["faculty", "program_chair"],
		chain: ["program_chair"],
	},
	mid_cycle_attainment: {
		preparers: ["faculty"],
		chain: ["program_chair"],
	},
	resource_monitoring: {
		preparers: ["dean", "program_chair"],
		chain: ["vpaa"],
	},
	peer_observation: {
		preparers: ["program_chair", "faculty"],
		chain: ["program_chair", "dean", "aqau", "vpaa"],
	},
	exhibition_feedback: {
		preparers: ["program_chair", "faculty"],
		chain: ["program_chair", "dean", "aqau", "vpaa"],
	},
	clo_perception_survey: {
		preparers: ["program_chair", "faculty"],
		chain: ["program_chair", "dean"],
	},

	// --- CHECK / roll-up chain ---
	course_assessment_report: {
		preparers: ["faculty"],
		chain: ["program_chair", "dean", "aqau", "vpaa"],
	},
	clo_attainment_summary: {
		preparers: ["faculty"],
		chain: ["program_chair"],
	},
	plo_attainment_summary: {
		preparers: ["program_chair"],
		chain: ["program_chair", "dean", "aqau", "vpaa"],
	},
	cohort_tracking: {
		preparers: ["program_chair", "faculty"],
		chain: ["program_chair", "dean"],
		filers: ["aqau"],
	},
	student_exit_survey: {
		preparers: ["program_chair", "faculty"],
		chain: ["program_chair", "dean"],
		filers: ["aqau"],
	},
	portfolio_assessment_record: {
		preparers: ["faculty", "program_chair"],
		chain: [],
		filers: ["aqau"],
	},
	capstone_panel_evaluation: {
		preparers: ["faculty", "program_chair"],
		chain: [],
		filers: ["aqau"],
	},
	alumni_tracer: {
		preparers: ["program_chair", "faculty"],
		chain: ["program_chair", "dean"],
		filers: ["aqau"],
	},
	employer_satisfaction_survey: {
		preparers: ["program_chair", "faculty"],
		chain: ["program_chair", "dean"],
		filers: ["aqau"],
	},

	// --- ACT / CQI loop ---
	plo_gap_analysis: {
		preparers: ["program_chair"],
		chain: ["dean", "vpaa"],
		filers: ["aqau"],
	},
	cqi_action_plan: {
		preparers: ["program_chair"],
		chain: ["dean"],
		filers: ["aqau"],
	},
	annual_program_report: {
		preparers: ["program_chair"],
		chain: ["dean", "vpaa"],
		filers: ["aqau"],
	},
	closing_the_loop: {
		preparers: ["program_chair"],
		chain: ["aqau"],
	},
	systemic_gap_report: {
		preparers: ["dean"],
		chain: ["vpaa"],
		filers: ["aqau"],
	},
	capa_plan: {
		preparers: ["dean"],
		chain: ["vpaa"],
		filers: ["aqau"],
	},
	institutional_review: {
		preparers: ["aqau"],
		chain: ["vpaa"],
	},

	// --- Manual forms added from the canonical form catalog ---
	program_outcomes_matrix: {
		preparers: ["program_chair"],
		chain: [],
		filers: ["aqau"],
	},
	plo_peo_matrix: {
		preparers: ["program_chair"],
		chain: [],
		filers: ["aqau"],
	},
	rubric_test_bank_registry: {
		preparers: ["dean", "program_chair", "faculty"],
		chain: ["aqau"],
	},
	cqi_implementation_monitoring: {
		preparers: ["dean", "program_chair"],
		chain: ["vpaa"],
		filers: ["aqau"],
	},
	curriculum_evaluation_summary: {
		preparers: ["program_chair", "dean", "faculty"],
		chain: ["dean", "vpaa"],
		filers: ["aqau"],
	},
	ojt_supervisor_evaluation: {
		preparers: ["faculty", "program_chair"],
		chain: ["program_chair"],
		filers: ["aqau"],
	},
	ojt_satisfactory_summary: {
		preparers: ["faculty", "program_chair", "dean"],
		chain: ["dean"],
		filers: ["aqau"],
	},
	clo_achievement_survey: {
		preparers: ["faculty", "program_chair"],
		chain: [],
		filers: ["aqau"],
	},
	multi_section_clo_consolidation: {
		preparers: ["program_chair", "faculty"],
		chain: ["dean"],
	},
	student_exit_questionnaire: {
		preparers: ["faculty", "program_chair"],
		chain: ["program_chair"],
		filers: ["aqau"],
	},
	student_exit_interview: {
		preparers: ["faculty", "program_chair"],
		chain: [],
	},
	exit_interview_tabulation: {
		preparers: ["program_chair", "faculty"],
		chain: ["dean"],
		filers: ["aqau"],
	},
	student_plo_profile: {
		preparers: ["program_chair"],
		chain: ["dean"],
		filers: ["aqau"],
	},
	alumni_attainment_survey: {
		preparers: ["faculty", "program_chair"],
		chain: ["program_chair"],
		filers: ["aqau"],
	},
	industry_partner_survey: {
		preparers: ["faculty", "program_chair"],
		chain: [],
	},
	employer_validation_survey: {
		preparers: ["faculty", "program_chair"],
		chain: [],
		filers: ["aqau"],
	},
	peo_attainment_report: {
		preparers: ["program_chair"],
		chain: ["dean"],
		filers: ["aqau"],
	},
	pac_validation_record: {
		preparers: ["program_chair", "faculty"],
		chain: ["dean"],
		filers: ["aqau"],
	},
	college_pac_peo_summary: {
		preparers: ["dean"],
		chain: ["vpaa"],
	},
	// --- ACT / at-risk intervention (client requirement, see ROADMAP.md) ---
	action_taken: {
		preparers: ["faculty", "program_chair"],
		chain: ["program_chair", "dean", "aqau", "vpaa"],
	},
};

/** Is `role` allowed on `feature`? */
export function canAccess(
	role: UserRole | undefined,
	feature: FeatureKey,
): boolean {
	if (!role) return false;
	return (FEATURE_ACCESS[feature] as readonly string[]).includes(role);
}

/** The allow-list for a feature (for `requireRole` / nav `roles`). */
export function featureRoles(feature: FeatureKey): readonly UserRole[] {
	return FEATURE_ACCESS[feature];
}

/**
 * Who may open the screen for a stable form code: preparers ∪ approval
 * chain ∪ filing roles ∪ `system_admin` (the backend's workflow override).
 *
 * Unknown/no-code screens return every role — matching the backend's
 * `DEFAULT_APPROVAL_ROUTE` fallback philosophy (nothing to prepare yet).
 */
export function formRoles(code: string): readonly UserRole[] {
	const route = FORM_ACCESS[code];
	if (!route) return USER_ROLES;
	const roles = new Set<UserRole>(route.preparers);
	for (const role of [...route.chain, ...(route.filers ?? [])]) roles.add(role);
	roles.add("system_admin");
	return [...roles];
}

/**
 * Who may actually **open** a form screen — `formRoles(code)` unless the
 * screen's own route gate is deliberately narrower than the approval route.
 *
 * Today's only override: `clo_raw_data` renders the class-record **upload**
 * screen, whose `layout.tsx` gates to `CLASS_RECORD_SCREEN_ROLES` (faculty +
 * admin) even though the form's preparers still include `program_chair`.
 *
 * Use this for links rendered to an arbitrary role (the approval/evidence
 * panels' "Open form screen"), so a reader is never sent to a route that
 * redirects them to `/dashboard`. Keep it in sync with the screen's
 * `requireRole(...)` call.
 */
export function screenRoles(code: string): readonly UserRole[] {
	if (code === "clo_raw_data") {
		// NOTE: approvers need the filed view; edit mode stays capture-role gated.
		return [...new Set([...CLASS_RECORD_SCREEN_ROLES, ...formRoles(code)])];
	}
	return formRoles(code);
}

/**
 * Who may **prepare** (create/submit) the screen for a stable form code —
 * the preparer list only, with no approval-chain rungs and no `system_admin`
 * override.
 *
 * This drives **navigation visibility** (`config/navigation.ts` → sidebar and
 * `/forms` index): show a role only what it actually does. Approver-only
 * access is still reachable through the approval inbox, and stays enforced by
 * `formRoles()` (the route gate above) + the backend — hiding a link never
 * changes authority.
 *
 * Unknown codes fall back to every role, matching `formRoles`.
 */
export function preparerRoles(code: string): readonly UserRole[] {
	return FORM_ACCESS[code]?.preparers ?? USER_ROLES;
}
