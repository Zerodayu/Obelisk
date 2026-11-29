import { CHECK_FORM_SLUGS } from "../check-slugs";
import { PERIODIC_FORM_SLUGS } from "../periodic-slugs";

const PAYLOAD_ROUTES: Record<string, string> = {
	course_assessment_report: "/car/:id",
	clo_attainment_summary: "/rollup/clo-attainment-summary/:id",
	plo_attainment_summary: "/rollup/plo-attainment-summary/:id",
	cohort_tracking: "/rollup/cohort-tracking/:id",
	curriculum_map: "/plan/curriculum-map/:id",
	assessment_calendar: "/plan/assessment-calendar/:id",
	plo_gap_analysis: "/cqi/plo-gap-analysis/:id",
	cqi_action_plan: "/cqi/cqi-action-plan/:id",
	closing_the_loop: "/cqi/closing-the-loop/:id",
	annual_program_report: "/cqi/annual-program-report/:id",
	target_setting_matrix: "/plan/target-setting-matrix/:id",
	assessment_budget: "/plan/assessment-budget/:id",
};

for (const [code, slug] of Object.entries(CHECK_FORM_SLUGS)) {
	PAYLOAD_ROUTES[code] = `/check/${slug}/:id`;
}
for (const [code, slug] of Object.entries(PERIODIC_FORM_SLUGS)) {
	PAYLOAD_ROUTES[code] = `/periodic/${slug}/:id`;
}

/** Existing module assembler for a bespoke form; generic forms use stored data. */
export function formPayloadRoute(code: string): string | null {
	return PAYLOAD_ROUTES[code] ?? null;
}
