/**
 * Layout lookup shared by edit and filed-submission views. All 41 canonical
 * manual forms are registered, plus authored layouts for supporting codes
 * with no xref entry (manual/supporting.ts); the rest keep the generic dump.
 */

import {
	assessmentCalendarLayout,
	cqiImplementationMonitoringLayout,
	curriculumMapLayout,
	ploPeoMatrixLayout,
	portfolioRoadmapLayout,
	programOutcomesMatrixLayout,
	rubricTestBankRegistryLayout,
} from "./manual/batch-1";
import {
	capstonePanelEvaluationLayout,
	cloRawDataLayout,
	curriculumEvaluationSummaryLayout,
	midCycleAttainmentLayout,
	ojtSatisfactorySummaryLayout,
	ojtSupervisorEvaluationLayout,
	portfolioAssessmentRecordLayout,
} from "./manual/batch-2";
import {
	cloAchievementSurveyLayout,
	cloAttainmentSummaryLayout,
	cloPerceptionSurveyLayout,
	multiSectionCloConsolidationLayout,
	studentExitInterviewLayout,
	studentExitQuestionnaireLayout,
	studentExitSurveyLayout,
} from "./manual/batch-3";
import {
	courseAssessmentReportLayout,
	cqiActionPlanLayout,
	cohortTrackingLayout,
	exitInterviewTabulationLayout,
	ploAttainmentSummaryLayout,
	ploGapAnalysisLayout,
	studentPloProfileLayout,
} from "./manual/batch-4";
import {
	alumniAttainmentSurveyLayout,
	alumniTracerLayout,
	annualProgramReportLayout,
	closingTheLoopLayout,
	employerSatisfactionSurveyLayout,
	employerValidationSurveyLayout,
	industryPartnerSurveyLayout,
} from "./manual/batch-5";
import {
	capaPlanLayout,
	collegePacPeoSummaryLayout,
	institutionalReviewLayout,
	pacValidationRecordLayout,
	peoAttainmentReportLayout,
	systemicGapReportLayout,
} from "./manual/batch-6";
import {
	assessmentBudgetLayout,
	exhibitionFeedbackLayout,
	peerObservationLayout,
	resourceMonitoringLayout,
	stakeholderConsultationLayout,
	targetSettingMatrixLayout,
} from "./manual/supporting";
import type { FormLayout } from "./types";

/** Manual catalog order is also the stable lookup order for all 41 forms. */
export const FORM_LAYOUTS: Record<string, FormLayout> = {
	program_outcomes_matrix: programOutcomesMatrixLayout,
	plo_peo_matrix: ploPeoMatrixLayout,
	curriculum_map: curriculumMapLayout,
	portfolio_roadmap: portfolioRoadmapLayout,
	assessment_calendar: assessmentCalendarLayout,
	rubric_test_bank_registry: rubricTestBankRegistryLayout,
	cqi_implementation_monitoring: cqiImplementationMonitoringLayout,
	clo_raw_data: cloRawDataLayout,
	curriculum_evaluation_summary: curriculumEvaluationSummaryLayout,
	ojt_supervisor_evaluation: ojtSupervisorEvaluationLayout,
	portfolio_assessment_record: portfolioAssessmentRecordLayout,
	capstone_panel_evaluation: capstonePanelEvaluationLayout,
	ojt_satisfactory_summary: ojtSatisfactorySummaryLayout,
	mid_cycle_attainment: midCycleAttainmentLayout,
	clo_achievement_survey: cloAchievementSurveyLayout,
	clo_perception_survey: cloPerceptionSurveyLayout,
	multi_section_clo_consolidation: multiSectionCloConsolidationLayout,
	clo_attainment_summary: cloAttainmentSummaryLayout,
	student_exit_questionnaire: studentExitQuestionnaireLayout,
	student_exit_survey: studentExitSurveyLayout,
	student_exit_interview: studentExitInterviewLayout,
	exit_interview_tabulation: exitInterviewTabulationLayout,
	course_assessment_report: courseAssessmentReportLayout,
	student_plo_profile: studentPloProfileLayout,
	plo_attainment_summary: ploAttainmentSummaryLayout,
	cohort_tracking: cohortTrackingLayout,
	plo_gap_analysis: ploGapAnalysisLayout,
	cqi_action_plan: cqiActionPlanLayout,
	annual_program_report: annualProgramReportLayout,
	closing_the_loop: closingTheLoopLayout,
	alumni_attainment_survey: alumniAttainmentSurveyLayout,
	alumni_tracer: alumniTracerLayout,
	industry_partner_survey: industryPartnerSurveyLayout,
	employer_validation_survey: employerValidationSurveyLayout,
	employer_satisfaction_survey: employerSatisfactionSurveyLayout,
	peo_attainment_report: peoAttainmentReportLayout,
	pac_validation_record: pacValidationRecordLayout,
	college_pac_peo_summary: collegePacPeoSummaryLayout,
	systemic_gap_report: systemicGapReportLayout,
	capa_plan: capaPlanLayout,
	institutional_review: institutionalReviewLayout,
	// NOTE: supporting codes with authored layouts (no xref entry).
	peer_observation: peerObservationLayout,
	target_setting_matrix: targetSettingMatrixLayout,
	assessment_budget: assessmentBudgetLayout,
	resource_monitoring: resourceMonitoringLayout,
	exhibition_feedback: exhibitionFeedbackLayout,
	stakeholder_consultation: stakeholderConsultationLayout,
};

/**
 * Human-readable titles for supporting / operational workflow codes that have
 * bespoke UI screens without a manual `F01–F41` layout entry.
 */
export const SUPPORTING_FORM_TITLES: Record<string, string> = {
	action_taken: "Action-Taken Record (At-Risk Students)",
	plo_management: "PLO Management",
};

/** `undefined` = no layout yet; the caller falls back to the generic dump. */
export function layoutForCode(
	code: string | undefined | null,
): FormLayout | undefined {
	return code ? FORM_LAYOUTS[code] : undefined;
}

/** Resolve a human-readable title for any canonical or supporting form code. */
export function titleForCode(code: string | undefined | null): string {
	if (!code) return "";
	return FORM_LAYOUTS[code]?.title ?? SUPPORTING_FORM_TITLES[code] ?? code;
}

export type {
	ChecklistItem,
	Column,
	Field,
	FormLayout,
	LayoutBlock,
	Section,
	SignatureSlot,
	TableSpec,
} from "./types";
