/** Fixed 6 root-cause categories used across CQI, gap analysis, and CAR forms. */
export const ROOT_CAUSES = [
	"1-Curriculum Design",
	"2-Instruction & Pedagogy",
	"3-Assessment Design",
	"4-Student Factors",
	"5-Resources & Tools",
	"6-Industry & Field Alignment",
] as const;

/** Bloom's taxonomy levels — CAR P1 CLO mapping table. */
export const BLOOMS_LEVELS = [
	"Remember",
	"Understand",
	"Apply",
	"Analyze",
	"Evaluate",
	"Create",
] as const;

/**
 * I-P-D stage letters → the manual's spelled-out names. Mirrors the selector
 * in `clo-plo-map-panel.tsx` and the backend's `IPD_STAGE_LABELS`
 * (`apps/backend/lib/forms/justification.ts`).
 */
export const IPD_STAGES: Record<string, { letter: string; label: string }> = {
	i: { letter: "I", label: "Introduction" },
	p: { letter: "P", label: "Proficiency" },
	d: { letter: "D", label: "Demonstration" },
};

/**
 * CAR P1 "Assessment Types" column — the instruments a CLO is evidenced by.
 * Mirrors `ASSESSMENT_GROUP_LABELS` in the backend's
 * `apps/backend/lib/forms/justification.ts`; keep the two in sync so the
 * approval card renders exactly what the CAR form recorded.
 */
export const ASSESSMENT_TYPES = [
	"Exam",
	"Rubric",
	"Perf.Task",
	"Portfolio",
] as const;

/** Annual Program Assessment Report attachments checklist. */
export const APAR_ATTACHMENT_LABELS: Record<string, string> = {
	cohort_tracking: "Cohort Tracking Sheet",
	clo_attainment_summary_s1: "CLO Attainment Summary (Sem 1)",
	clo_attainment_summary_s2: "CLO Attainment Summary (Sem 2)",
	plo_attainment_summary: "PLO Attainment Summary",
	cqi_action_plan_current: "CQI Action Plan (Current)",
	cqi_action_plan_prior: "CQI Action Plan (Prior)",
	course_assessment_report_s1: "CAR (Sem 1)",
	course_assessment_report_s2: "CAR (Sem 2)",
	closing_the_loop: "Closing the Loop",
};

/** Annual Program Assessment Report narrative sections. */
export const APAR_NARRATIVE_LABELS: Record<string, string> = {
	c1FullYearPloSummary: "C1 — Full-Year PLO Summary",
	c2CohortIpdProgression: "C2 — Cohort IPD Progression",
	c3IndirectEvidence: "C3 — Indirect Evidence",
	c4CqiInterventions: "C4 — CQI Interventions",
	c5Recommendations: "C5 — Recommendations",
};

/** Badge tone — mirrors `components/reui/badge.tsx` variants. */
export type StatusBadgeVariant =
	| "default"
	| "outline"
	| "secondary"
	| "info-light"
	| "success-light"
	| "warning-light"
	| "destructive-light";

export interface HumanizedStatus {
	label: string;
	variant: StatusBadgeVariant;
}

/**
 * Humanized status pills — replace raw lowercase enums everywhere in UI + PDF.
 * Covers `RecommendationStatus`, CQI `LoopStatus`, approval states.
 */
const STATUS_MAP: Record<string, HumanizedStatus> = {
	pending_review: { label: "Pending Review", variant: "info-light" },
	pending: { label: "Pending Review", variant: "info-light" },
	acknowledged: { label: "Approved", variant: "success-light" },
	approved: { label: "Approved", variant: "success-light" },
	actioned: { label: "Actioned", variant: "success-light" },
	dismissed: { label: "Dismissed", variant: "secondary" },
	closed: { label: "Closed", variant: "success-light" },
	open_reassess: { label: "Open — Re-assess", variant: "warning-light" },
	open_re_assess: { label: "Open — Re-assess", variant: "warning-light" },
	open_not_implemented: {
		label: "Open — Not Implemented",
		variant: "destructive-light",
	},
	open: { label: "Open", variant: "warning-light" },
	unassessed: { label: "Unassessed", variant: "secondary" },
};

/** Normalize + humanize a raw enum string; falls back to a title-cased form. */
export function humanizeStatus(
	status: string | null | undefined,
): HumanizedStatus {
	if (!status) return { label: "—", variant: "secondary" };
	const key = status
		.trim()
		.toLowerCase()
		.replaceAll("-", "_")
		.replaceAll(" ", "_")
		.replace(/_+/g, "_");
	if (STATUS_MAP[key]) return STATUS_MAP[key];
	const titled = status
		.trim()
		.replaceAll("_", " ")
		.replace(/\b\w/g, (c) => c.toUpperCase());
	return { label: titled, variant: "secondary" };
}

/** `Proposed, pending faculty review` pill for co-located pending AI proposals. */
export const PROPOSED_PENDING_REVIEW_LABEL = "Proposed, pending faculty review";
