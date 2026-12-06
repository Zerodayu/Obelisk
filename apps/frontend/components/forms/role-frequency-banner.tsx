"use client";

import { CalendarClockIcon, GitBranchIcon, UserCheckIcon } from "lucide-react";

import { FORM_ACCESS, type UserRole } from "@/lib/role-access";
import { roleLabel } from "@/lib/roles";

const FREQUENCY_BY_CODE: Record<string, string> = {
	program_outcomes_matrix: "Setup / On Curriculum Revision",
	plo_peo_matrix: "Setup / On Curriculum Revision",
	curriculum_map: "Setup / On Curriculum Revision",
	portfolio_roadmap: "Setup / On Curriculum Revision",
	target_setting_matrix: "Setup / Annual Review",
	rubric_test_bank_registry: "Setup / Annual Calibration",
	assessment_calendar: "Annual (Start of AY)",
	assessment_budget: "Annual (Planning Cycle)",
	resource_monitoring: "Annual / End of AY",
	cqi_implementation_monitoring: "Per Term",
	clo_raw_data: "Per Term",
	curriculum_evaluation_summary: "End of Term",
	ojt_supervisor_evaluation: "End of OJT Term",
	portfolio_assessment_record: "Per Portfolio Milestone",
	capstone_panel_evaluation: "End of Capstone Term",
	ojt_satisfactory_summary: "End of OJT Term",
	mid_cycle_attainment: "Mid-Semester",
	clo_achievement_survey: "End of Term",
	clo_perception_survey: "End of Term",
	multi_section_clo_consolidation: "End of Term",
	clo_attainment_summary: "End of Term",
	student_exit_questionnaire: "End of Term",
	student_exit_survey: "End of Term",
	student_exit_interview: "Graduating Term",
	exit_interview_tabulation: "Graduating Term",
	course_assessment_report: "End of Term",
	student_plo_profile: "Annual / End of Year",
	plo_attainment_summary: "Annual",
	cohort_tracking: "Annual",
	plo_gap_analysis: "Annual",
	cqi_action_plan: "Annual",
	annual_program_report: "Annual (Due June 30)",
	closing_the_loop: "Annual (Follow-Up Cycle)",
	alumni_attainment_survey: "Biennial (Every 2 Years)",
	alumni_tracer: "Biennial (18-mo cooldown)",
	industry_partner_survey: "Biennial (Every 2 Years)",
	employer_validation_survey: "Biennial (Every 2 Years)",
	employer_satisfaction_survey: "Biennial (18-mo cooldown)",
	peo_attainment_report: "Biennial (Every 2 Years)",
	pac_validation_record: "Annual (After PEO/PLO Cycle)",
	college_pac_peo_summary: "Annual (After Program PACs)",
	systemic_gap_report: "On Systemic Trigger (3 Cycles < 70%)",
	capa_plan: "On Systemic Trigger (Max 8 Actions)",
	institutional_review: "Annual (QMR Review)",
	peer_observation: "Per Term",
	exhibition_feedback: "Per Exhibition Event",
	action_taken: "Per Term (At-Risk Students)",
};

const SOURCE_BY_CODE: Record<string, string> = {
	college_pac_peo_summary: "Program PAC Validation Records across college",
	institutional_review:
		"Program APARs, CTL Reviews, Systemic Gap Reports & CQI Action Plans",
	clo_perception_survey: "Student CLO Self-Assessments + Direct CLO Attainment",
	multi_section_clo_consolidation:
		"Section Course Assessment Reports & Perception Surveys",
	student_exit_survey: "Student Exit Questionnaires (Years 1–4)",
	exit_interview_tabulation: "Graduating Student Exit Interviews",
	ojt_satisfactory_summary: "OJT Supervisor Evaluations",
	alumni_tracer: "Alumni Attainment Surveys",
	employer_satisfaction_survey: "Employer Validation Surveys",
	annual_program_report:
		"PLO Summary, Cohort Tracking (auto-attached), Gap Analysis & CQI Plan",
	closing_the_loop: "CQI Action Plan & Current Attainment Re-check",
	plo_attainment_summary: "Approved Section Course Assessment Reports",
	cohort_tracking: "Year-Level Section Attainment & Curriculum Map",
	plo_gap_analysis: "PLO Attainment Summary (<70% Gaps)",
	cqi_action_plan: "PLO Gap Analysis & AI Recommendations",
};

export function RoleFrequencyBanner({ code }: { code: string }) {
	const route = FORM_ACCESS[code];
	const completedBy = route?.preparers?.length
		? route.preparers.map((r) => roleLabel(r as UserRole)).join(" / ")
		: "Assigned Academic Officer";
	const chainLabel = route?.chain?.length
		? route.chain.map((r) => roleLabel(r as UserRole)).join(" → ")
		: "Direct Filing";
	const frequency = FREQUENCY_BY_CODE[code] ?? "Per Academic Cycle";
	const source = SOURCE_BY_CODE[code];

	return (
		<div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-2xl border border-border bg-background px-3.5 py-2 text-xs">
			<span className="inline-flex items-center gap-1.5">
				<UserCheckIcon className="size-3.5 text-muted-foreground" />
				<strong className="font-medium text-foreground">
					Completed by:
				</strong>{" "}
				{completedBy}
			</span>
			<span aria-hidden="true" className="text-muted-foreground">
				|
			</span>
			<span className="inline-flex items-center gap-1.5">
				<GitBranchIcon className="size-3.5 text-muted-foreground" />
				<strong className="font-medium text-foreground">Approval:</strong>{" "}
				{chainLabel}
			</span>
			<span aria-hidden="true" className="text-muted-foreground">
				|
			</span>
			<span className="inline-flex items-center gap-1.5">
				<CalendarClockIcon className="size-3.5 text-muted-foreground" />
				<strong className="font-medium text-foreground">Frequency:</strong>{" "}
				{frequency}
			</span>
			{source ? (
				<>
					<span aria-hidden="true" className="text-muted-foreground">
						|
					</span>
					<span>
						<strong className="font-medium text-foreground">Source:</strong>{" "}
						{source}
					</span>
				</>
			) : null}
		</div>
	);
}
