"use client";

import { useAtomValue, useSetAtom } from "jotai";
import {
	CheckCircle2Icon,
	ClockIcon,
	RefreshCwIcon,
	ShieldAlertIcon,
} from "lucide-react";
import { Fragment, useMemo, useState } from "react";

import { AssessmentBudgetForm } from "@/components/forms/assessment-budget-form";
import CapaPlanForm from "@/components/forms/capa-plan-form";
import { GenericManualForm } from "@/components/forms/generic-manual-form";
import ResourceMonitoringForm from "@/components/forms/resource-monitoring-form";
import SystemicGapReportForm from "@/components/forms/systemic-gap-report-form";
import {
	KioskShell,
	type KioskStepDef,
	StepPanel,
	useVisitedSteps,
} from "@/components/kiosk/kiosk-shell";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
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

export function EscalationKiosk() {
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const visibleSubmissions = useAtomValue(formSubmissionsDataAtom);
	const mySubmissions = useAtomValue(mySubmissionsDataAtom);
	const refreshVisible = useSetAtom(refreshFormSubmissionsAtom);
	const refreshMine = useSetAtom(refreshMySubmissionsAtom);

	const [activeStepId, setActiveStepId] = useState("college-pac");
	const contextKey = `${programId}|${termId}`;
	const visitedSteps = useVisitedSteps(activeStepId, contextKey);

	const mergedSubmissions = useMemo(() => {
		const byId = new Map<string, FormSubmissionRecord>();
		for (const item of [...visibleSubmissions, ...mySubmissions]) {
			byId.set(item.id, item);
		}
		return [...byId.values()];
	}, [visibleSubmissions, mySubmissions]);

	const programFiltered = useMemo(
		() =>
			mergedSubmissions.filter(
				(s) => !programId.trim() || s.programId === programId.trim(),
			),
		[mergedSubmissions, programId],
	);

	const approvedCohortCycles = useMemo(() => {
		const terms = new Set<string>();
		for (const s of programFiltered) {
			if (s.formType?.code === "cohort_tracking" && s.status === "approved") {
				terms.add(s.termId);
			}
		}
		return terms.size;
	}, [programFiltered]);

	const isCollegePacFiled = useMemo(
		() =>
			programFiltered.some(
				(s) =>
					s.formType?.code === "college_pac_peo_summary" &&
					(!termId.trim() || s.termId === termId.trim()) &&
					(s.status === "submitted" || s.status === "approved"),
			),
		[programFiltered, termId],
	);

	const isSystemicGapApproved = useMemo(
		() =>
			programFiltered.some(
				(s) =>
					s.formType?.code === "systemic_gap_report" &&
					(!termId.trim() || s.termId === termId.trim()) &&
					s.status === "approved",
			),
		[programFiltered, termId],
	);

	const isCapaActive = useMemo(
		() =>
			programFiltered.some(
				(s) =>
					s.formType?.code === "capa_plan" &&
					(!termId.trim() || s.termId === termId.trim()) &&
					(s.status === "submitted" || s.status === "approved"),
			),
		[programFiltered, termId],
	);

	const isBudgetFiled = useMemo(
		() =>
			programFiltered.some(
				(s) =>
					s.formType?.code === "assessment_budget" &&
					(!termId.trim() || s.termId === termId.trim()) &&
					(s.status === "submitted" || s.status === "approved"),
			),
		[programFiltered, termId],
	);

	const isResourceFiled = useMemo(
		() =>
			programFiltered.some(
				(s) =>
					s.formType?.code === "resource_monitoring" &&
					(!termId.trim() || s.termId === termId.trim()) &&
					(s.status === "submitted" || s.status === "approved"),
			),
		[programFiltered, termId],
	);

	const cycleThresholdMet = approvedCohortCycles >= 3;

	const steps: KioskStepDef[] = [
		{
			id: "college-pac",
			title: "College PAC Validation",
			subtitle: "Consolidate program PAC PEO validations",
			status: isCollegePacFiled ? "completed" : "ready",
			statusLabel: isCollegePacFiled ? "Submitted / Approved" : "Ready",
		},
		{
			id: "systemic-gap",
			title: "Systemic Gap Escalation",
			subtitle: "Multi-cycle persistent PLO/PEO escalation",
			status: isSystemicGapApproved
				? "completed"
				: cycleThresholdMet
					? "attention"
					: "ready",
			statusLabel: isSystemicGapApproved
				? "Approved"
				: `${approvedCohortCycles} / 3 cohort cycles`,
		},
		{
			id: "capa-plan",
			title: "CAPA Plan",
			subtitle: "Corrective & Preventive Action escalation",
			status: isSystemicGapApproved
				? isCapaActive
					? "completed"
					: "ready"
				: "locked",
			statusLabel: isSystemicGapApproved
				? isCapaActive
					? "Active"
					: "Unlocked"
				: "Approve Systemic Gap to unlock",
			lockReason:
				"CAPA Plan requires an approved Systemic Gap Report before it can be initialized or submitted.",
			unlockStepId: "systemic-gap",
		},
		{
			id: "assessment-budget",
			title: "Assessment Budget",
			subtitle: "Annual college budget plan (Dean → VPAA)",
			status: isBudgetFiled ? "completed" : "ready",
			statusLabel: isBudgetFiled ? "Submitted / Approved" : "Plan budget",
		},
		{
			id: "resource-monitoring",
			title: "Resource Monitoring",
			subtitle: "Track approved budget acquisitions",
			status: isResourceFiled ? "completed" : "ready",
			statusLabel: isResourceFiled ? "Monitored" : "Track acquisitions",
		},
	];

	return (
		<KioskShell
			title="College Validation & Escalation"
			description="Review College PAC PEO validations, escalate persistent multi-cycle PLO/PEO gaps, and manage Corrective & Preventive Action (CAPA) Plans."
			steps={steps}
			activeStepId={activeStepId}
			onStepChange={setActiveStepId}
			hideSectionSelector
			headerAction={
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={() => {
						refreshVisible();
						refreshMine();
					}}
				>
					<RefreshCwIcon className="mr-1.5 size-3.5" />
					Refresh Status
				</Button>
			}
		>
			<StepPanel
				active={activeStepId === "college-pac"}
				visited={visitedSteps.has("college-pac")}
			>
				<div className="bg-card space-y-4 rounded-xl border p-5 shadow-xs">
					<div className="border-b pb-4">
						<h3 className="text-base font-semibold">
							Step 1 — College PAC PEO Validation Summary
						</h3>
						<p className="text-muted-foreground mt-0.5 text-xs">
							Consolidates annual program PAC validation records across the
							college for VPAA endorsement.
						</p>
					</div>
					<Fragment key={contextKey}>
						<GenericManualForm
							code="college_pac_peo_summary"
							hideWizardStepper
						/>
					</Fragment>
				</div>
			</StepPanel>

			<StepPanel
				active={activeStepId === "systemic-gap"}
				visited={visitedSteps.has("systemic-gap")}
			>
				<div className="bg-card space-y-5 rounded-xl border p-5 shadow-xs">
					<div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
						<div className="space-y-1">
							<h3 className="text-base font-semibold">
								Step 2 — Systemic Gap Report
							</h3>
							<p className="text-muted-foreground text-xs">
								Escalates persistent PLO/PEO shortfalls to VPAA &amp; AQAU.
							</p>
						</div>
						<Badge
							variant={cycleThresholdMet ? "success-light" : "warning-light"}
							size="sm"
						>
							{cycleThresholdMet ? (
								<CheckCircle2Icon className="mr-1 size-3" />
							) : (
								<ClockIcon className="mr-1 size-3" />
							)}
							{approvedCohortCycles} / 3 approved cohort cycles
						</Badge>
					</div>

					<div className="flex items-start gap-3 rounded-lg border bg-background p-3.5 text-xs text-slate-700">
						<ShieldAlertIcon className="mt-0.5 size-4 shrink-0 text-amber-600" />
						<div className="space-y-0.5">
							<p className="font-semibold text-slate-900">
								Systemic Trigger Readiness
							</p>
							<p>
								Requires 3 consecutive approved Year-Level Cohort Tracking
								cycles with a NOT MET PLO before the backend allows final
								submission. Currently{" "}
								<span className="font-semibold">{approvedCohortCycles}</span>{" "}
								approved cohort{" "}
								{approvedCohortCycles === 1 ? "cycle" : "cycles"} detected for
								the selected scope.
							</p>
						</div>
					</div>

					<Fragment key={contextKey}>
						<SystemicGapReportForm />
					</Fragment>
				</div>
			</StepPanel>

			{isSystemicGapApproved ? (
				<StepPanel
					active={activeStepId === "capa-plan"}
					visited={visitedSteps.has("capa-plan")}
				>
					<div className="bg-card space-y-4 rounded-xl border p-5 shadow-xs">
						<div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
							<div className="space-y-1">
								<h3 className="text-base font-semibold">
									Step 3 — Corrective and Preventive Action (CAPA) Plan
								</h3>
								<p className="text-muted-foreground text-xs">
									Define structural interventions, budget, and AQAU progress
									reviews linked to the approved Systemic Gap Report.
								</p>
							</div>
							<Badge variant="success-light" size="sm">
								<CheckCircle2Icon className="mr-1 size-3" />
								Systemic Gap Approved
							</Badge>
						</div>
						<Fragment key={contextKey}>
							<CapaPlanForm />
						</Fragment>
					</div>
				</StepPanel>
			) : null}

			<StepPanel
				active={activeStepId === "assessment-budget"}
				visited={visitedSteps.has("assessment-budget")}
			>
				<div className="bg-card space-y-4 rounded-xl border p-5 shadow-xs">
					<div className="border-b pb-4">
						<h3 className="text-base font-semibold">
							Step 4 — Assessment Budget
						</h3>
						<p className="text-muted-foreground mt-0.5 text-xs">
							Prepare and submit the college assessment resource budget for VPAA
							endorsement (IAP §4.1.1 Step 10).
						</p>
					</div>
					<Fragment key={contextKey}>
						<AssessmentBudgetForm />
					</Fragment>
				</div>
			</StepPanel>

			<StepPanel
				active={activeStepId === "resource-monitoring"}
				visited={visitedSteps.has("resource-monitoring")}
			>
				<div className="bg-card space-y-4 rounded-xl border p-5 shadow-xs">
					<div className="border-b pb-4">
						<h3 className="text-base font-semibold">
							Step 5 — Resource Monitoring
						</h3>
						<p className="text-muted-foreground mt-0.5 text-xs">
							Track approved budget line-item acquisitions and CQI
							implementation progress across programs.
						</p>
					</div>
					<Fragment key={contextKey}>
						<ResourceMonitoringForm />
					</Fragment>
				</div>
			</StepPanel>
		</KioskShell>
	);
}
