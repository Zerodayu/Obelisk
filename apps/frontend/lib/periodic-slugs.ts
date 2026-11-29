/**
 * Periodic / institutional form codes → URL path segment (snake_case →
 * kebab-case), matching the backend `/api/v1/periodic/*` route names.
 *
 * NOTE: kept out of `server/actions/periodic.ts` on purpose — a `"use server"`
 * module may only export async functions, and re-exporting this object from it
 * makes every periodic action call die at module eval
 * (`invalid-use-server-value`, no toast either way). Same rule as
 * `lib/check-slugs.ts`.
 *
 * Canonical forms without a bespoke screen use the generic manual route;
 * these slugs still resolve existing periodic-service submissions for filed views.
 */

export const PERIODIC_FORM_SLUGS = {
	resource_monitoring: "resource-monitoring",
	systemic_gap_report: "systemic-gap-report",
	capa_plan: "capa-plan",
	institutional_review: "institutional-review",
	alumni_tracer: "alumni-tracer",
	employer_satisfaction_survey: "employer-survey",
	portfolio_roadmap: "portfolio-roadmap",
} as const;

export type PeriodicFormCode = keyof typeof PERIODIC_FORM_SLUGS;
