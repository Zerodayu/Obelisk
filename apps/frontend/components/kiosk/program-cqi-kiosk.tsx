"use client";

import { useAtomValue, useSetAtom } from "jotai";
import {
	ArrowLeftIcon,
	ArrowRightIcon,
	CheckCircle2Icon,
	ClockIcon,
	RefreshCwIcon,
	UsersIcon,
} from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";

import { AiRecommendationsForm } from "@/components/forms/ai-recommendations-form";
import { AparForm } from "@/components/forms/apar-form";
import { CohortTrackingForm } from "@/components/forms/cohort-tracking-form";
import { CohortTrackingGrid } from "@/components/forms/cohort-tracking-grid";
import { CqiActionPlanForm } from "@/components/forms/cqi-action-plan-form";
import { CtlForm } from "@/components/forms/ctl-form";
import { PloGapAnalysisForm } from "@/components/forms/plo-gap-analysis-form";
import { PloSummaryForm } from "@/components/forms/plo-summary-form";
import {
	type EvidenceGroupDef,
	KioskShell,
	type KioskStepDef,
	StepPanel,
	useVisitedSteps,
} from "@/components/kiosk/kiosk-shell";
import {
	getOrFetchProgramRuns,
	invalidateProgramRuns,
} from "@/components/kiosk/workflow-status-cache";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/api-client";
import {
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import {
	type FormSubmissionRecord,
	formSubmissionsDataAtom,
	mySubmissionsDataAtom,
	refreshFormSubmissionsAtom,
	refreshMySubmissionsAtom,
} from "@/lib/store/atoms/forms";
import { listClassSections } from "@/server/actions/academic";

const PROGRAM_EVIDENCE_GROUPS: EvidenceGroupDef[] = [
	{
		label: "Exit Feedback",
		items: [
			{
				code: "student_exit_questionnaire",
				title: "Student Exit Questionnaire",
				href: "/forms/manual/student_exit_questionnaire",
				description: "Graduating student PLO attainment questionnaire.",
			},
			{
				code: "student_exit_survey",
				title: "Student Exit Survey Tabulation",
				href: "/forms/check/student-exit-survey",
				description: "Year-level exit survey ratings and divergence themes.",
			},
			{
				code: "student_exit_interview",
				title: "Student Exit Interview",
				href: "/forms/manual/student_exit_interview",
				description: "Qualitative graduating student interview record.",
			},
			{
				code: "exit_interview_tabulation",
				title: "Exit Interview Tabulation",
				href: "/forms/manual/exit_interview_tabulation",
				description: "Consolidated indirect exit interview summary.",
			},
		],
	},
	{
		label: "Alumni, Employer & PAC",
		items: [
			{
				code: "alumni_attainment_survey",
				title: "Alumni PLO & PEO Attainment Survey",
				href: "/forms/manual/alumni_attainment_survey",
				description: "Graduate outcome survey (periodic).",
			},
			{
				code: "alumni_tracer",
				title: "Alumni Tracer Study Report",
				href: "/forms/manual/alumni_tracer",
				description: "Consolidated alumni tracer study report.",
				hint: "18-month biennial cooldown enforced between approved filings.",
			},
			{
				code: "industry_partner_survey",
				title: "Industry / Internship Partner Survey",
				href: "/forms/manual/industry_partner_survey",
				description: "Industry partner competency feedback record.",
			},
			{
				code: "employer_validation_survey",
				title: "Employer Validation Survey",
				href: "/forms/manual/employer_validation_survey",
				description: "Employer PLO & PEO validation instrument.",
			},
			{
				code: "employer_satisfaction_survey",
				title: "Employer Satisfaction Survey Report",
				href: "/forms/manual/employer_satisfaction_survey",
				description: "Consolidated employer satisfaction report.",
				hint: "18-month biennial cooldown enforced between approved filings.",
			},
			{
				code: "peo_attainment_report",
				title: "PEO Attainment Report",
				href: "/forms/manual/peo_attainment_report",
				description: "Program Educational Objectives attainment calculation.",
			},
			{
				code: "pac_validation_record",
				title: "PAC PLO–PEO Validation Record",
				href: "/forms/manual/pac_validation_record",
				description: "Annual Program Advisory Council validation record.",
			},
		],
	},
	{
		label: "Monitoring",
		items: [
			{
				code: "cqi_implementation_monitoring",
				title: "CQI Implementation Monitoring Report",
				href: "/forms/manual/cqi_implementation_monitoring",
				description: "Tracks execution of planned CQI interventions.",
			},
			{
				code: "curriculum_evaluation_summary",
				title: "Curriculum Evaluation Results Summary",
				href: "/forms/manual/curriculum_evaluation_summary",
				description: "Periodic curriculum effectiveness review.",
			},
			{
				code: "resource_monitoring",
				title: "Resource Monitoring",
				href: "/forms/periodic/resource-monitoring",
				description:
					"Resource acquisition across PDCA phases & CQI action implementation.",
			},
		],
	},
];

export function ProgramCqiKiosk() {
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const visibleSubmissions = useAtomValue(formSubmissionsDataAtom);
	const mySubmissions = useAtomValue(mySubmissionsDataAtom);
	const refreshVisible = useSetAtom(refreshFormSubmissionsAtom);
	const refreshMine = useSetAtom(refreshMySubmissionsAtom);

	const [activeStepId, setActiveStepId] = useState("plo-summary");
	const [breakdownOpen, setBreakdownOpen] = useState(false);
	const [checking, setChecking] = useState(false);
	const [hasComputationRun, setHasComputationRun] = useState(false);

	const contextKey = `${programId}|${termId}`;
	const visitedSteps = useVisitedSteps(activeStepId, contextKey);

	const mergedSubmissions = useMemo(() => {
		const byId = new Map<string, FormSubmissionRecord>();
		for (const item of [...visibleSubmissions, ...mySubmissions]) {
			byId.set(item.id, item);
		}
		return [...byId.values()];
	}, [visibleSubmissions, mySubmissions]);

	const matchesContext = useCallback(
		(code: string) =>
			mergedSubmissions.filter(
				(s) =>
					s.formType?.code === code &&
					(!programId.trim() || s.programId === programId.trim()) &&
					(!termId.trim() || s.termId === termId.trim()),
			),
		[mergedSubmissions, programId, termId],
	);

	const hasRollupSubmission = useMemo(
		() =>
			matchesContext("plo_attainment_summary").length > 0 ||
			matchesContext("cohort_tracking").length > 0,
		[matchesContext],
	);

	const isCohortApproved = useMemo(
		() =>
			matchesContext("cohort_tracking").some((s) => s.status === "approved"),
		[matchesContext],
	);

	const checkPrerequisites = useCallback(
		async (forceRefresh = false) => {
			const pid = programId.trim();
			const tid = termId.trim();
			if (!pid || !tid) {
				setHasComputationRun(false);
				return;
			}
			const cacheKey = `${pid}|${tid}`;
			if (forceRefresh) {
				invalidateProgramRuns(cacheKey);
				refreshVisible();
				refreshMine();
			}
			setChecking(true);
			try {
				const anyRun = await getOrFetchProgramRuns(cacheKey, async () => {
					const sectionsRes = await listClassSections(pid, tid);
					if (!sectionsRes.ok || sectionsRes.data.length === 0) {
						return false;
					}
					const checks = await Promise.all(
						sectionsRes.data.slice(0, 10).map((section) =>
							api
								.get<{ rows?: unknown[] }>("/rollup/clo-attainment", {
									query: { classSectionId: section.id },
								})
								.catch(() => null),
						),
					);
					return checks.some((c) => Boolean(c?.rows && c.rows.length > 0));
				});
				setHasComputationRun(anyRun || hasRollupSubmission);
			} finally {
				setChecking(false);
			}
		},
		[programId, termId, hasRollupSubmission, refreshVisible, refreshMine],
	);

	useEffect(() => {
		void checkPrerequisites(false);
	}, [checkPrerequisites]);

	const hasProgramTerm = Boolean(programId.trim() && termId.trim());
	const ploSummaryExists = matchesContext("plo_attainment_summary").length > 0;
	const cohortExists = matchesContext("cohort_tracking").length > 0;
	const gapExists = matchesContext("plo_gap_analysis").length > 0;
	const cqiPlanExists = matchesContext("cqi_action_plan").length > 0;
	const aparDone = matchesContext("annual_program_report").some(
		(s) => s.status === "approved" || s.status === "submitted",
	);

	const steps: KioskStepDef[] = [
		{
			id: "plo-summary",
			title: "Program PLO Summary",
			subtitle: "Step 1 · Program-level PLO attainment",
			status: !hasProgramTerm
				? "locked"
				: !hasComputationRun
					? "locked"
					: ploSummaryExists
						? "completed"
						: "ready",
			statusLabel: !hasProgramTerm
				? "Select context"
				: !hasComputationRun
					? "No course runs yet"
					: ploSummaryExists
						? "Generated"
						: "Ready",
			lockReason: !hasProgramTerm
				? "Select a Program and Academic Term in Academic Context above."
				: "Requires at least one uploaded course class record in the selected program and term before generating Program PLO Summary.",
		},
		{
			id: "cohort-tracking",
			title: "Year-Level Cohort Tracking",
			subtitle: "Step 2 · Attainment across Y1–Y4 cohorts",
			status: !hasProgramTerm
				? "locked"
				: !hasComputationRun
					? "locked"
					: isCohortApproved
						? "completed"
						: cohortExists
							? "ready"
							: "ready",
			statusLabel: !hasProgramTerm
				? "Select context"
				: !hasComputationRun
					? "No course runs yet"
					: isCohortApproved
						? "Approved"
						: cohortExists
							? "Draft / Submitted"
							: "Ready",
			lockReason: !hasProgramTerm
				? "Select a Program and Academic Term in Academic Context above."
				: "Requires at least one uploaded course class record in the selected program and term before tracking year-level cohorts.",
		},
		{
			id: "gap-analysis",
			title: "PLO Gap Analysis",
			subtitle: "Step 3 · Root-cause shortfall matrix",
			status:
				hasComputationRun && hasRollupSubmission
					? gapExists
						? "completed"
						: "ready"
					: "locked",
			statusLabel:
				hasComputationRun && hasRollupSubmission
					? gapExists
						? "Analyzed"
						: "Unlocked"
					: "Complete Step 1 or 2",
			lockReason:
				"Generate Program PLO Summary (Step 1) or Year-Level Cohort Tracking (Step 2) first so gap metrics can be computed.",
			unlockStepId: "plo-summary",
		},
		{
			id: "cqi-plan",
			title: "CQI Action Plan & AI",
			subtitle: "Step 4 · Action items & AI adoption",
			status:
				hasComputationRun && hasRollupSubmission
					? cqiPlanExists
						? "completed"
						: "ready"
					: "locked",
			statusLabel:
				hasComputationRun && hasRollupSubmission
					? cqiPlanExists
						? "Plan Active"
						: "Unlocked"
					: "Complete Step 1 or 2",
			lockReason:
				"Generate Program PLO Summary (Step 1) or Year-Level Cohort Tracking (Step 2) first so CQI action items can be populated.",
			unlockStepId: "plo-summary",
		},
		{
			id: "ctl-review",
			title: "Closing-the-Loop (CTL) Review",
			subtitle: "Step 5 · Verify re-assessment outcomes",
			status: hasComputationRun && hasRollupSubmission ? "ready" : "locked",
			statusLabel:
				hasComputationRun && hasRollupSubmission
					? "Unlocked"
					: "Complete Step 1 or 2",
			lockReason:
				"Generate Program PLO Summary (Step 1) or Year-Level Cohort Tracking (Step 2) first.",
			unlockStepId: "plo-summary",
		},
		{
			id: "apar",
			title: "Annual Program Report (APAR)",
			subtitle: "Step 6 · Final annual program submission",
			status: isCohortApproved
				? aparDone
					? "completed"
					: "ready"
				: "attention",
			statusLabel: isCohortApproved
				? aparDone
					? "Submitted"
					: "APAR Unlocked"
				: "Needs Cohort Approval",
		},
	];

	return (
		<KioskShell
			title="Program PLO & CQI Cycle"
			description="Follow steps 1 to 6 sequentially to review program PLO attainment, track year-level cohorts, diagnose gaps, adopt CQI actions, close the loop, and submit the Annual Program Assessment Report."
			steps={steps}
			activeStepId={activeStepId}
			onStepChange={setActiveStepId}
			hideSectionSelector
			hideFooterNav
			headerAction={
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={checking}
					onClick={() => void checkPrerequisites(true)}
				>
					<RefreshCwIcon
						className={`mr-1.5 size-3.5 ${checking ? "animate-spin" : ""}`}
					/>
					Refresh Status
				</Button>
			}
			evidenceTitle="Stakeholder Surveys & Periodic Reports"
			evidenceDescription="Exit surveys and interviews, alumni/employer/PAC periodic reports, and curriculum/resource monitoring."
			evidenceGroups={PROGRAM_EVIDENCE_GROUPS}
			programId={programId}
			termId={termId}
		>
			{hasProgramTerm && hasComputationRun ? (
				<StepPanel
					active={activeStepId === "plo-summary"}
					visited={visitedSteps.has("plo-summary")}
				>
					<div className="bg-card space-y-5 rounded-xl border p-5 shadow-xs">
						<div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
							<div className="space-y-1">
								<h3 className="text-base font-semibold">
									Step 1 — Program PLO Attainment Summary
								</h3>
								<p className="text-muted-foreground text-xs">
									Compute program-wide PLO attainment across uploaded course
									sections for the selected academic term.
								</p>
							</div>
							<Button
								type="button"
								size="sm"
								variant="outline"
								onClick={() => setBreakdownOpen(true)}
							>
								<UsersIcon className="mr-1.5 size-3.5" />
								View Student Breakdown
							</Button>
						</div>

						<Fragment key={contextKey}>
							<PloSummaryForm />
						</Fragment>

						<div className="flex justify-end border-t pt-4">
							<Button
								type="button"
								onClick={() => setActiveStepId("cohort-tracking")}
							>
								Continue to Year-Level Cohort Tracking
								<ArrowRightIcon className="ml-1.5 size-4" />
							</Button>
						</div>
					</div>

					<Dialog
						open={breakdownOpen}
						onOpenChange={(details) => setBreakdownOpen(details.open)}
					>
						<DialogContent size="5xl">
							<DialogHeader>
								<DialogTitle>Per-Student PLO &amp; CLO Breakdown</DialogTitle>
								<DialogDescription>
									Student-level CLO and mapped PLO attainment records across the
									selected program and term.
								</DialogDescription>
							</DialogHeader>
							<DialogBody className="max-h-96 overflow-y-auto">
								<CohortTrackingGrid />
							</DialogBody>
						</DialogContent>
					</Dialog>
				</StepPanel>
			) : null}

			{hasProgramTerm && hasComputationRun ? (
				<StepPanel
					active={activeStepId === "cohort-tracking"}
					visited={visitedSteps.has("cohort-tracking")}
				>
					<div className="bg-card space-y-5 rounded-xl border p-5 shadow-xs">
						<div className="space-y-1 border-b pb-4">
							<h3 className="text-base font-semibold">
								Step 2 — Year-Level Cohort Tracking
							</h3>
							<p className="text-muted-foreground text-xs">
								Track attainment across Year 1 through Year 4 cohorts. Approving
								this cohort tracking record unlocks final submission of the
								Annual Program Assessment Report in Step 5.
							</p>
						</div>

						<Fragment key={contextKey}>
							<CohortTrackingForm />
						</Fragment>

						<div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
							<Button
								type="button"
								variant="outline"
								onClick={() => setActiveStepId("plo-summary")}
							>
								<ArrowLeftIcon className="mr-1.5 size-4" />
								Previous: Program PLO Summary
							</Button>
							<Button
								type="button"
								onClick={() => setActiveStepId("gap-analysis")}
							>
								Continue to PLO Gap Analysis
								<ArrowRightIcon className="ml-1.5 size-4" />
							</Button>
						</div>
					</div>
				</StepPanel>
			) : null}

			{hasComputationRun && hasRollupSubmission ? (
				<StepPanel
					active={activeStepId === "gap-analysis"}
					visited={visitedSteps.has("gap-analysis")}
				>
					<div className="bg-card space-y-5 rounded-xl border p-5 shadow-xs">
						<div className="space-y-1 border-b pb-4">
							<h3 className="text-base font-semibold">
								Step 3 — PLO Gap Analysis
							</h3>
							<p className="text-muted-foreground text-xs">
								Identify cohorts below target attainment and document root-cause
								analyses before creating CQI action items.
							</p>
						</div>

						<Fragment key={contextKey}>
							<PloGapAnalysisForm />
						</Fragment>

						<div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
							<Button
								type="button"
								variant="outline"
								onClick={() => setActiveStepId("cohort-tracking")}
							>
								<ArrowLeftIcon className="mr-1.5 size-4" />
								Previous: Year-Level Cohort Tracking
							</Button>
							<Button type="button" onClick={() => setActiveStepId("cqi-plan")}>
								Continue to CQI Action Plan &amp; AI
								<ArrowRightIcon className="ml-1.5 size-4" />
							</Button>
						</div>
					</div>
				</StepPanel>
			) : null}

			{hasComputationRun && hasRollupSubmission ? (
				<StepPanel
					active={activeStepId === "cqi-plan"}
					visited={visitedSteps.has("cqi-plan")}
				>
					<div className="bg-card space-y-5 rounded-xl border p-5 shadow-xs">
						<div className="space-y-1 border-b pb-4">
							<h3 className="text-base font-semibold">
								Step 4 — CQI Action Plan &amp; AI Recommendations
							</h3>
							<p className="text-muted-foreground text-xs">
								Author interventions for open PLO gaps and adopt institutional
								AI proposals directly into the CQI Action Plan.
							</p>
						</div>

						<Fragment key={contextKey}>
							<div className="grid gap-6 lg:grid-cols-12">
								<div className="lg:col-span-7">
									<CqiActionPlanForm />
								</div>
								<div className="lg:col-span-5">
									<AiRecommendationsForm />
								</div>
							</div>
						</Fragment>

						<div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
							<Button
								type="button"
								variant="outline"
								onClick={() => setActiveStepId("gap-analysis")}
							>
								<ArrowLeftIcon className="mr-1.5 size-4" />
								Previous: PLO Gap Analysis
							</Button>
							<Button
								type="button"
								onClick={() => setActiveStepId("ctl-review")}
							>
								Continue to Closing-the-Loop Review
								<ArrowRightIcon className="ml-1.5 size-4" />
							</Button>
						</div>
					</div>
				</StepPanel>
			) : null}

			{hasComputationRun && hasRollupSubmission ? (
				<StepPanel
					active={activeStepId === "ctl-review"}
					visited={visitedSteps.has("ctl-review")}
				>
					<div className="bg-card space-y-5 rounded-xl border p-5 shadow-xs">
						<div className="space-y-1 border-b pb-4">
							<h3 className="text-base font-semibold">
								Step 5 — Closing-the-Loop (CTL) Review
							</h3>
							<p className="text-muted-foreground text-xs">
								Verify re-assessment outcomes across prior CQI interventions and
								document five-condition loop closure before filing the Annual
								Program Report.
							</p>
						</div>

						<Fragment key={contextKey}>
							<CtlForm />
						</Fragment>

						<div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
							<Button
								type="button"
								variant="outline"
								onClick={() => setActiveStepId("cqi-plan")}
							>
								<ArrowLeftIcon className="mr-1.5 size-4" />
								Previous: CQI Action Plan &amp; AI
							</Button>
							<Button type="button" onClick={() => setActiveStepId("apar")}>
								Continue to Annual Program Report
								<ArrowRightIcon className="ml-1.5 size-4" />
							</Button>
						</div>
					</div>
				</StepPanel>
			) : null}

			<StepPanel
				active={activeStepId === "apar"}
				visited={visitedSteps.has("apar")}
			>
				<div className="bg-card space-y-5 rounded-xl border p-5 shadow-xs">
					<div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
						<div className="space-y-1">
							<div className="flex flex-wrap items-center gap-2">
								<h3 className="text-base font-semibold">
									Step 6 — Annual Program Assessment Report (APAR)
								</h3>
								{isCohortApproved ? (
									<Badge variant="success-light" size="sm">
										<CheckCircle2Icon className="mr-1 size-3" />
										Cohort Tracking Auto-Attached
									</Badge>
								) : (
									<Badge variant="warning-light" size="sm">
										<ClockIcon className="mr-1 size-3" />
										Needs approved Cohort Tracking from Step 2
									</Badge>
								)}
							</div>
							<p className="text-muted-foreground text-xs">
								Review program-level KPIs, automatically attach the approved
								Cohort Tracking sheet, complete narratives, and submit.
							</p>
						</div>
					</div>

					{!isCohortApproved ? (
						<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
							<div>
								<p className="font-semibold">
									Prerequisite Notice for Annual Program Report
								</p>
								<p className="mt-0.5 text-amber-800">
									You can draft and save the Annual Program Report below, but
									final submission requires an approved Year-Level Cohort
									Tracking record from Step 2.
								</p>
							</div>
							<Button
								type="button"
								size="sm"
								variant="outline"
								onClick={() => setActiveStepId("cohort-tracking")}
							>
								Go to Step 2: Year-Level Cohort Tracking
							</Button>
						</div>
					) : null}

					<Fragment key={contextKey}>
						<AparForm hideWizardStepper />
					</Fragment>

					<div className="flex justify-start border-t pt-4">
						<Button
							type="button"
							variant="outline"
							onClick={() => setActiveStepId("ctl-review")}
						>
							<ArrowLeftIcon className="mr-1.5 size-4" />
							Previous: Closing-the-Loop Review
						</Button>
					</div>
				</div>
			</StepPanel>
		</KioskShell>
	);
}
