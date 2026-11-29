/**
 * Per-form tag registry — client mirror of `apps/backend/lib/forms/form-tags.ts`
 * (the manual's Tag legend: Setup / Record / Submit / Live), drift-guarded by
 * `apps/backend/test/unit/form-tags-sync.test.ts`. Pure data module.
 *
 * Setup/Record forms file with no approval chain; the "My Submissions" inbox
 * shows only forms that descend one (`formNeedsApproval`).
 */

export type FormTag = "setup" | "record" | "submit" | "live";

/** Manual tags for every registered stable form code (explicit, no inference). */
export const FORM_TAGS: Record<string, FormTag> = {
	// --- Setup — offline validation; files directly ---
	program_outcomes_matrix: "setup",
	plo_peo_matrix: "setup",
	curriculum_map: "setup",
	target_setting_matrix: "setup",

	// --- Record — retained evidence; files directly ---
	clo_achievement_survey: "record",
	student_exit_interview: "record",
	industry_partner_survey: "record",
	employer_validation_survey: "record",
	exhibition_feedback: "record",
	portfolio_assessment_record: "record",
	capstone_panel_evaluation: "record",

	// --- Live — approved, then kept open across cycles ---
	cqi_action_plan: "live",
	capa_plan: "live",

	// --- Submit — registered digital approval/receipt chain ---
	portfolio_roadmap: "submit",
	assessment_calendar: "submit",
	rubric_test_bank_registry: "submit",
	clo_raw_data: "submit",
	ojt_supervisor_evaluation: "submit",
	student_exit_questionnaire: "submit",
	alumni_attainment_survey: "submit",
	clo_attainment_summary: "submit",
	cohort_tracking: "submit",
	cqi_implementation_monitoring: "submit",
	curriculum_evaluation_summary: "submit",
	ojt_satisfactory_summary: "submit",
	multi_section_clo_consolidation: "submit",
	exit_interview_tabulation: "submit",
	student_plo_profile: "submit",
	peo_attainment_report: "submit",
	pac_validation_record: "submit",
	college_pac_peo_summary: "submit",
	stakeholder_consultation: "submit",
	assessment_budget: "submit",
	plo_management: "submit",
	mid_cycle_attainment: "submit",
	resource_monitoring: "submit",
	peer_observation: "submit",
	clo_perception_survey: "submit",
	course_assessment_report: "submit",
	plo_attainment_summary: "submit",
	student_exit_survey: "submit",
	alumni_tracer: "submit",
	employer_satisfaction_survey: "submit",
	plo_gap_analysis: "submit",
	annual_program_report: "submit",
	closing_the_loop: "submit",
	systemic_gap_report: "submit",
	institutional_review: "submit",
	// NOTE: not in the manual; final approval clears the selected AtRiskFlag rows.
	action_taken: "submit",
};

/** The manual's tag for a code; unknown codes default to `submit`. */
export function formTag(code: string): FormTag {
	return FORM_TAGS[code] ?? "submit";
}

/** Does this form descend an approval chain? False for Setup/Record tags. */
export function formNeedsApproval(code: string): boolean {
	const tag = formTag(code);
	return tag !== "setup" && tag !== "record";
}
