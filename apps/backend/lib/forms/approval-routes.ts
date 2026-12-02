import { ARCHIVE_ROLES } from "@lib/role-access";
import type { ApproverRole, UserRole } from "@prisma/generated/prisma/enums";

import {
	APPROVAL_CHAIN,
	type ApprovalStepInput,
	validateApprovalChain,
} from "./state-machine";

/**
 * Canonical location for the archive allow-list is `lib/role-access.ts`
 * (the role → feature vocabulary); re-exported here because the archive
 * workflow action lives in this module.
 */
export { ARCHIVE_ROLES };

/**
 * Per-form approval routing + workflow authorization.
 *
 * Each stable form code maps to an {@link ApprovalRoute}: the roles allowed to
 * prepare (submit) the form, its ordered digital approval chain, and optional
 * filing-only roles. Manual forms stop at the cross-reference's stated approval
 * depth; receipt/copy roles do not become approval steps.
 *
 * The VPAA never prepares a form. Parties without an `ApproverRole` value
 * (Curriculum Committee, PAC, panels, School President) stay in the manual's
 * signature block. Where the President is the highest office, VPAA is the
 * existing digital proxy; the printed signature slot still names the President.
 * Legacy non-manual routes keep their historical chain, and
 * {@link ascendToVpaa} remains available for those routes.
 *
 * The service layer derives `ApprovalStep` rows from this registry on submit;
 * clients never choose the chain. Authorization for the workflow actions
 * (submit / decide / archive) lives here too, so the controller stays thin.
 */

/** Roles that may appear in an approval chain (`ApproverRole` enum values). */
export const APPROVER_ROLES = APPROVAL_CHAIN;

/**
 * Roles that may prepare (submit) a form on the default (unregistered-code)
 * route. `vpaa` is deliberately absent: the top of the hierarchy reviews
 * (final approval), generates the AI report, and archives — it never
 * originates a submission.
 */
const INSTITUTIONAL_ROLES = [
	"faculty",
	"program_chair",
	"dean",
	"aqau",
] as const satisfies readonly UserRole[];

export interface ApprovalRoute {
	/**
	 * Roles allowed to prepare/submit this form (`UserRole` values).
	 * Never contains `vpaa` — the top role only reviews and archives.
	 */
	preparerRoles: readonly UserRole[];
	/**
	 * Ordered digital approval chain in canonical ascending order. Empty means
	 * the form files directly; offline sign-offs remain in its manual layout.
	 */
	chain: readonly ApproverRole[];
	/** Roles that receive a filed copy but never decide an approval step. */
	filingRoles?: readonly UserRole[];
}

/**
 * Extend a legacy entry chain upward to VPAA.
 *
 * Manual forms use explicit chains below; this helper remains for legacy
 * non-manual routes that historically filled every canonical rung:
 *
 * - `["program_chair"]` → `[program_chair, dean, aqau, vpaa]`
 * - `["dean", "aqau"]` → `[dean, aqau, vpaa]`
 * - `["aqau"]` → `[aqau, vpaa]`
 * - `["vpaa"]` → `[vpaa]` (already at the top)
 *
 * Throws at module load on an empty or non-ascending base chain, so a bad
 * registry entry fails fast instead of producing a broken submission.
 */
export function ascendToVpaa(
	base: readonly ApproverRole[],
): readonly ApproverRole[] {
	if (base.length === 0) {
		throw new Error("ascendToVpaa: entry chain must not be empty");
	}
	validateApprovalChain(
		base.map((approverRole, index) => ({
			approverRole,
			sequenceNo: index + 1,
		})),
	);
	const entry = APPROVAL_CHAIN.indexOf(base[0]);
	if (entry === -1) {
		throw new Error(`ascendToVpaa: unknown approver role ${base[0]}`);
	}
	return APPROVAL_CHAIN.slice(entry);
}

/**
 * Registry keyed by `FormType.code`. Manual chains mirror the cross-reference's
 * digital approval depth; `filingRoles` preserves receipt/copy access separately.
 */
export const APPROVAL_ROUTES: Record<string, ApprovalRoute> = {
	// --- PLAN-phase setup ------------------------------------------------------
	plo_management: {
		// PLO entity stewardship (not a paper OBE form): the chair proposes the
		// outcome, the dean approves it; no AQAU/VPAA ladder.
		preparerRoles: ["program_chair", "dean"],
		chain: ["dean"],
	},
	curriculum_map: {
		// Curriculum Committee review is an offline manual sign-off; AQAU files it.
		preparerRoles: ["program_chair", "faculty"],
		chain: [],
		filingRoles: ["aqau"],
	},
	portfolio_roadmap: {
		// "Program Chair (with Faculty) → Dean → AQAU | Portfolio programs only"
		preparerRoles: ["program_chair", "faculty"],
		chain: ["dean"],
		filingRoles: ["aqau"],
	},
	assessment_calendar: {
		// "Program Chair → Dean → AQAU"
		preparerRoles: ["program_chair"],
		chain: ["dean"],
		filingRoles: ["aqau"],
	},
	target_setting_matrix: {
		// "Program Chair/Dean → AQAU"
		preparerRoles: ["program_chair", "dean"],
		chain: ascendToVpaa(["aqau"]),
	},
	stakeholder_consultation: {
		// "Program Office/Dean → Program Chair"
		preparerRoles: ["program_chair", "faculty", "dean"],
		chain: ascendToVpaa(["program_chair"]),
	},
	assessment_budget: {
		// "Dean → VPAA (copy AQAU)"
		preparerRoles: ["dean"],
		chain: ascendToVpaa(["vpaa"]),
	},

	// --- DO / data capture -----------------------------------------------------
	clo_raw_data: {
		// "Faculty → Program Chair" — chairs capture on behalf of their program.
		preparerRoles: ["faculty", "program_chair"],
		chain: ["program_chair"],
	},
	mid_cycle_attainment: {
		// "Faculty → Program Chair"
		preparerRoles: ["faculty"],
		chain: ["program_chair"],
	},
	resource_monitoring: {
		// "Dean/Program Chair → VPAA"
		preparerRoles: ["dean", "program_chair"],
		chain: ascendToVpaa(["vpaa"]),
	},
	peer_observation: {
		// "Program Chair/Senior Faculty → Program Chair" — same-role chain is
		// sanctioned by the manual (the chair may review a senior faculty's form).
		preparerRoles: ["program_chair", "faculty"],
		chain: ascendToVpaa(["program_chair"]),
	},
	exhibition_feedback: {
		// "Program Chair/Industry Liaison → Program Chair"
		preparerRoles: ["program_chair", "faculty"],
		chain: ascendToVpaa(["program_chair"]),
	},
	clo_perception_survey: {
		// "Program Office → Program Chair" — the dean rung stops a
		// chair-prepared row from auto-filing as its own approval.
		preparerRoles: ["program_chair", "faculty"],
		chain: ["program_chair", "dean"],
	},

	// --- CHECK / roll-up chain -------------------------------------------------
	course_assessment_report: {
		// NOTE: product request overrides the manual's Chair-only depth —
		// "Faculty → Program Chair → AQAU" becomes the full canonical ladder.
		preparerRoles: ["faculty"],
		chain: APPROVAL_CHAIN,
	},
	clo_attainment_summary: {
		// "Faculty → Program Chair"
		preparerRoles: ["faculty"],
		chain: ["program_chair"],
	},
	plo_attainment_summary: {
		// NOTE: product request overrides the manual's Dean-only depth —
		// "Program Chair → Dean → AQAU" becomes the full canonical ladder.
		preparerRoles: ["program_chair"],
		chain: APPROVAL_CHAIN,
	},
	cohort_tracking: {
		// "Program Chair → AQAU" — faculty co-prepare (scoped to their program),
		// so the chair reviews their row; a chair-prepared row skips its own
		// rung (see chainStepsFor). The dean rung is kept from the existing
		// digital flow.
		preparerRoles: ["program_chair", "faculty"],
		chain: ["program_chair", "dean"],
		filingRoles: ["aqau"],
	},
	student_exit_survey: {
		// "Program Office → Program Chair" — the dean rung is kept from the
		// existing digital flow.
		preparerRoles: ["program_chair", "faculty"],
		chain: ["program_chair", "dean"],
		filingRoles: ["aqau"],
	},
	portfolio_assessment_record: {
		// "Faculty Panel → AQAU (copy Program Chair)"
		preparerRoles: ["faculty", "program_chair"],
		chain: [],
		filingRoles: ["aqau"],
	},
	capstone_panel_evaluation: {
		// "Panel Members → Program Chair → AQAU" — manual sign-off only; the
		// Record tag files it without digital approval steps.
		preparerRoles: ["faculty", "program_chair"],
		chain: [],
		filingRoles: ["aqau"],
	},
	alumni_tracer: {
		// "Research/Alumni Office → Program Chair → Dean"
		preparerRoles: ["program_chair", "faculty"],
		chain: ["program_chair", "dean"],
		filingRoles: ["aqau"],
	},
	employer_satisfaction_survey: {
		// "Industry Liaison → Program Chair → Dean"
		preparerRoles: ["program_chair", "faculty"],
		chain: ["program_chair", "dean"],
		filingRoles: ["aqau"],
	},

	// --- ACT / CQI loop --------------------------------------------------------
	plo_gap_analysis: {
		// "Program Chair → Dean" → VPAA receipt
		preparerRoles: ["program_chair"],
		chain: ["dean", "vpaa"],
		filingRoles: ["aqau"],
	},
	cqi_action_plan: {
		// "Program Chair → Dean (approval) → AQAU"
		preparerRoles: ["program_chair"],
		chain: ["dean"],
		filingRoles: ["aqau"],
	},
	annual_program_report: {
		// Dean endorses; VPAA notes; AQAU receives the filed copy.
		preparerRoles: ["program_chair"],
		chain: ["dean", "vpaa"],
		filingRoles: ["aqau"],
	},
	closing_the_loop: {
		// "Program Chair → AQAU"
		preparerRoles: ["program_chair"],
		chain: ["aqau"],
	},
	systemic_gap_report: {
		// "Dean → PAC + VPAA (copy AQAU)" — PAC is not an ApproverRole; AQAU is
		// copied only, so the chain is VPAA alone.
		preparerRoles: ["dean"],
		chain: ["vpaa"],
		filingRoles: ["aqau"],
	},
	capa_plan: {
		// "Dean/VPAA → AQAU" — VPAA drops off the preparer side (rule 2 above);
		// it still reviews and archives downstream.
		preparerRoles: ["dean"],
		chain: ["vpaa"],
		filingRoles: ["aqau"],
	},
	institutional_review: {
		// "VPAA/QA Office → President" — no President role exists, mapped to
		// VPAA; AQAU alone prepares (rule 2: VPAA never originates a submission).
		preparerRoles: ["aqau"],
		chain: ["vpaa"],
	},

	// --- Additional manual forms -------------------------------------------------
	program_outcomes_matrix: {
		preparerRoles: ["program_chair"],
		chain: [],
		filingRoles: ["aqau"],
	},
	plo_peo_matrix: {
		preparerRoles: ["program_chair"],
		chain: [],
		filingRoles: ["aqau"],
	},
	rubric_test_bank_registry: {
		preparerRoles: ["dean", "program_chair", "faculty"],
		chain: ["aqau"],
	},
	cqi_implementation_monitoring: {
		preparerRoles: ["dean", "program_chair"],
		chain: ["vpaa"],
		filingRoles: ["aqau"],
	},
	curriculum_evaluation_summary: {
		preparerRoles: ["program_chair", "dean", "faculty"],
		chain: ["dean", "vpaa"],
		filingRoles: ["aqau"],
	},
	ojt_supervisor_evaluation: {
		preparerRoles: ["faculty", "program_chair"],
		chain: ["program_chair"],
		filingRoles: ["aqau"],
	},
	ojt_satisfactory_summary: {
		preparerRoles: ["faculty", "program_chair", "dean"],
		chain: ["dean"],
		filingRoles: ["aqau"],
	},
	clo_achievement_survey: {
		preparerRoles: ["faculty", "program_chair"],
		chain: [],
		filingRoles: ["aqau"],
	},
	multi_section_clo_consolidation: {
		preparerRoles: ["program_chair", "faculty"],
		chain: ["dean"],
	},
	student_exit_questionnaire: {
		preparerRoles: ["faculty", "program_chair"],
		chain: ["program_chair"],
		filingRoles: ["aqau"],
	},
	student_exit_interview: {
		preparerRoles: ["faculty", "program_chair"],
		chain: [],
	},
	exit_interview_tabulation: {
		preparerRoles: ["program_chair", "faculty"],
		chain: ["dean"],
		filingRoles: ["aqau"],
	},
	student_plo_profile: {
		preparerRoles: ["program_chair"],
		chain: ["dean"],
		filingRoles: ["aqau"],
	},
	alumni_attainment_survey: {
		preparerRoles: ["faculty", "program_chair"],
		chain: ["program_chair"],
		filingRoles: ["aqau"],
	},
	industry_partner_survey: {
		preparerRoles: ["faculty", "program_chair"],
		chain: [],
	},
	employer_validation_survey: {
		preparerRoles: ["faculty", "program_chair"],
		chain: [],
		filingRoles: ["aqau"],
	},
	peo_attainment_report: {
		preparerRoles: ["program_chair"],
		chain: ["dean"],
		filingRoles: ["aqau"],
	},
	pac_validation_record: {
		preparerRoles: ["program_chair", "faculty"],
		chain: ["dean"],
		filingRoles: ["aqau"],
	},
	college_pac_peo_summary: {
		preparerRoles: ["dean"],
		chain: ["vpaa"],
	},

	// --- ACT / at-risk intervention ---------------------------------------------
	// Not in the manual — client requirement (see ROADMAP.md): the faculty member
	// who flagged an at-risk student records the intervention; it ascends
	// chair → dean → AQAU → VPAA, and the FINAL approval (VPAA) clears the
	// student's AtRiskFlag rows — the effect runs on the last step, per
	// `lib/forms/approval-effects.ts`.
	action_taken: {
		// "Faculty/Program Chair → Program Chair"
		preparerRoles: ["faculty", "program_chair"],
		chain: ascendToVpaa(["program_chair"]),
	},
};

/**
 * Fallback for form codes without an explicit route: any institutional role
 * **except the VPAA** may prepare (rule 2 — the top role never originates a
 * submission), and the submission descends the full canonical chain to VPAA.
 */
export const DEFAULT_APPROVAL_ROUTE: ApprovalRoute = {
	preparerRoles: INSTITUTIONAL_ROLES,
	chain: APPROVAL_CHAIN,
};

/** Resolve the approval route for a form code (falls back to the default). */
export function approvalRouteFor(formTypeCode: string): ApprovalRoute {
	return APPROVAL_ROUTES[formTypeCode] ?? DEFAULT_APPROVAL_ROUTE;
}

/**
 * Materialize a chain as ordered `ApprovalStep` input (1-based sequence nos).
 * Every registered chain is validated by `validateApprovalChain` so a bad
 * registry entry fails fast instead of producing a broken submission.
 */
export function chainSteps(
	chain: readonly ApproverRole[],
): ApprovalStepInput[] {
	const steps = chain.map((approverRole, index) => ({
		approverRole,
		sequenceNo: index + 1,
	}));
	validateApprovalChain(steps);
	return steps;
}

/**
 * Materialize the chain for a submission, dropping the submitter's own rung.
 *
 * A preparer may never sign their own row ({@link assertNotSelfApproval}), so a
 * step held by the submitter's role could never be decided and the submission
 * would sit in `submitted` forever. Skipping it starts the flow at the next
 * rung; an empty result means the submitter's role was the only approver, so
 * the submission files itself.
 */
export function chainStepsFor(
	chain: readonly ApproverRole[],
	submitterRole: string,
): ApprovalStepInput[] {
	return chainSteps(chain)
		.filter((step) => step.approverRole !== submitterRole)
		.map((step, index) => ({ ...step, sequenceNo: index + 1 }));
}

// --- Workflow authorization ---------------------------------------------------

/** 403 — caller's role does not permit this workflow action. */
export class ApprovalForbiddenError extends Error {
	readonly status = 403;
	constructor(message: string) {
		super(message);
		this.name = "ApprovalForbiddenError";
	}
}

/** 403 — caller is not the submission's owner. */
export class NotOwnerError extends Error {
	readonly status = 403;
	constructor(message = "Only the submission owner may perform this action") {
		super(message);
		this.name = "NotOwnerError";
	}
}

/**
 * May `callerRole` decide the pending step for `approverRole`?
 * The caller must hold exactly that role — except `system_admin`, which may
 * act on any step (authorization-matrix override, useful for demos/support).
 */
export function assertCanDecide(
	callerRole: string,
	approverRole: ApproverRole,
): void {
	if (callerRole === "system_admin") return;
	if (callerRole !== approverRole) {
		throw new ApprovalForbiddenError(
			`Only the ${approverRole} (or a system admin) may decide this approval step`,
		);
	}
}

/**
 * May `caller` **approve** a submission they prepared themselves? Never —
 * ten registered routes give `program_chair` both the preparer list and
 * rung 1, so without this the owner's own row lands in their pending inbox
 * and they could sign off on it. The owner may still *return* (withdraw)
 * their own row; that is checked separately by the caller.
 * shortcut: same-role approval by ANOTHER user stays allowed (the manual
 * sanctions the role overlap, e.g. peer_observation) — upgrade to a
 * distinct-signer split if accreditation requires it.
 */
export function assertNotSelfApproval(
	caller: { id: string; role: string },
	submission: { submittedByUserId: string | null },
): void {
	if (caller.role === "system_admin") return;
	if (submission.submittedByUserId === caller.id) {
		throw new ApprovalForbiddenError(
			"You may not approve your own submission — another holder of this role must sign it",
		);
	}
}

/**
 * May `caller` submit this submission? Requires ownership (or admin) **and**
 * a preparer role from the form's approval route.
 */
export function assertCanSubmit(
	caller: { id: string; role: string },
	submission: { submittedByUserId: string | null },
	route: ApprovalRoute,
): void {
	const isAdmin = caller.role === "system_admin";
	if (!isAdmin) {
		if (submission.submittedByUserId !== caller.id) {
			throw new NotOwnerError();
		}
		if (!(route.preparerRoles as readonly string[]).includes(caller.role)) {
			throw new ApprovalForbiddenError(
				`Your role (${caller.role}) may not prepare this form — expected one of: ${route.preparerRoles.join(", ")}`,
			);
		}
	}
}

/** May `callerRole` archive an approved submission? */
export function assertCanArchive(callerRole: string): void {
	if (!ARCHIVE_ROLES.includes(callerRole)) {
		throw new ApprovalForbiddenError(
			`Only ${ARCHIVE_ROLES.join("/")} may archive submissions`,
		);
	}
}
