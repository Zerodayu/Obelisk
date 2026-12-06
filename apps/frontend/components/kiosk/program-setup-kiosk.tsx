"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import { useAtomValue } from "jotai";
import {
	ArrowLeftIcon,
	ArrowRightIcon,
	ChevronDownIcon,
	ExternalLinkIcon,
	FileTextIcon,
} from "lucide-react";
import Link from "next/link";
import { Fragment, useState } from "react";

import { AssessmentCalendarForm } from "@/components/forms/assessment-calendar-form";
import { CurriculumMapForm } from "@/components/forms/curriculum-map-form";
import { TargetSettingMatrixForm } from "@/components/forms/target-setting-matrix-form";
import {
	KioskShell,
	type KioskStepDef,
	StepPanel,
	useVisitedSteps,
} from "@/components/kiosk/kiosk-shell";
import { PloManagementPanel } from "@/components/outcomes/plo-management-panel";
import { Button, buttonVariants } from "@/components/ui/button";
import {
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import { mySubmissionsDataAtom } from "@/lib/store/atoms/forms";

export function ProgramSetupKiosk() {
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const submissions = useAtomValue(mySubmissionsDataAtom);

	const [activeStepId, setActiveStepId] = useState("outcomes");
	const contextKey = `${programId}|${termId}`;
	const visitedSteps = useVisitedSteps(activeStepId, contextKey);
	const hasProgramTerm = Boolean(programId.trim() && termId.trim());

	const hasApprovedOrFiled = (code: string) =>
		hasProgramTerm &&
		submissions.some(
			(s) =>
				s.formType?.code === code &&
				s.programId === programId &&
				s.termId === termId &&
				(s.status === "approved" || s.status === "submitted"),
		);

	const steps: KioskStepDef[] = [
		{
			id: "outcomes",
			title: "Program Outcomes (PLOs)",
			subtitle: "Manage program learning outcomes",
			status: hasProgramTerm ? "ready" : "locked",
			statusLabel: hasProgramTerm ? "Configure PLOs" : "Pick program & term",
			lockReason: "Select a Program and Academic Term above to manage PLOs.",
		},
		{
			id: "curriculum-map",
			title: "Curriculum Map & Alignment",
			subtitle: "CLO–PLO connections & matrices",
			status: !hasProgramTerm
				? "locked"
				: hasApprovedOrFiled("curriculum_map")
					? "completed"
					: "ready",
			statusLabel: !hasProgramTerm
				? "Pick program & term"
				: hasApprovedOrFiled("curriculum_map")
					? "Submitted / Approved"
					: "Map CLOs to PLOs",
			lockReason:
				"Select a Program and Academic Term above to edit curriculum mappings.",
		},
		{
			id: "targets-rubrics",
			title: "Target Setting (≥70%) & Rubrics",
			subtitle: "Annual targets & rubric standards",
			status: !hasProgramTerm
				? "locked"
				: hasApprovedOrFiled("target_setting_matrix")
					? "completed"
					: "ready",
			statusLabel: !hasProgramTerm
				? "Pick program & term"
				: hasApprovedOrFiled("target_setting_matrix")
					? "Targets set"
					: "Set targets",
			lockReason:
				"Select a Program and Academic Term above to configure targets and rubrics.",
		},
		{
			id: "calendar",
			title: "Assessment Calendar",
			subtitle: "Schedule assessment milestones",
			status: !hasProgramTerm
				? "locked"
				: hasApprovedOrFiled("assessment_calendar")
					? "completed"
					: "ready",
			statusLabel: !hasProgramTerm
				? "Pick program & term"
				: hasApprovedOrFiled("assessment_calendar")
					? "Scheduled"
					: "Plan schedule",
			lockReason:
				"Select a Program and Academic Term above to plan the assessment calendar.",
		},
	];

	return (
		<KioskShell
			title="Program Outcomes & Setup"
			description="Configure Program Learning Outcomes, align courses via CLO–PLO connections, set ≥70% attainment targets, and schedule the assessment calendar."
			steps={steps}
			activeStepId={activeStepId}
			onStepChange={setActiveStepId}
			hideSectionSelector
			hideFooterNav
		>
			<StepPanel
				active={activeStepId === "outcomes"}
				visited={visitedSteps.has("outcomes")}
			>
				<div className="space-y-4">
					<div className="bg-card space-y-5 rounded-xl border p-5 shadow-xs">
						<div className="space-y-1 border-b pb-4">
							<h3 className="text-base font-semibold">
								Step 1 — Program Outcomes (PLOs)
							</h3>
							<p className="text-muted-foreground text-xs">
								Create, edit, or review your program&apos;s official Program
								Learning Outcomes. Approved PLOs power every curriculum map and
								attainment calculation.
							</p>
						</div>

						<Fragment key={contextKey}>
							<PloManagementPanel />
						</Fragment>

						<div className="flex justify-end border-t pt-4">
							<Button
								type="button"
								onClick={() => setActiveStepId("curriculum-map")}
							>
								Continue to Curriculum Map &amp; Alignment
								<ArrowRightIcon className="ml-1.5 size-4" />
							</Button>
						</div>
					</div>
				</div>
			</StepPanel>

			<StepPanel
				active={activeStepId === "curriculum-map"}
				visited={visitedSteps.has("curriculum-map")}
			>
				<div className="space-y-4">
					<div className="bg-card space-y-5 rounded-xl border p-5 shadow-xs">
						<div className="space-y-1 border-b pb-4">
							<h3 className="text-base font-semibold">
								Step 2 — Curriculum Map &amp; Alignment
							</h3>
							<p className="text-muted-foreground text-xs">
								Manage live CLO–PLO connections (contribution weights and
								Introduce / Practice / Demonstrate stages) that drive Excel
								Class Records and PLO rollups.
							</p>
						</div>

						<Fragment key={contextKey}>
							<CurriculumMapForm />
						</Fragment>

						<Collapsible.Root defaultOpen={false}>
							<Collapsible.Trigger className="hover:bg-muted/50 group/matrices flex w-full items-center justify-between gap-4 rounded-lg border px-4 py-3 text-left transition-colors">
								<div className="flex items-start gap-3">
									<FileTextIcon className="text-muted-foreground mt-0.5 size-4 shrink-0" />
									<div>
										<p className="text-foreground text-sm font-semibold">
											Optional: Institutional Alignment Matrices
										</p>
										<p className="text-muted-foreground mt-0.5 text-xs">
											VMG-to-GAs, PEOs, PLOs Mapping Matrix and PLO-to-PEO
											Mapping Matrix.
										</p>
									</div>
								</div>
								<span className="text-muted-foreground inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium">
									<span>Show / Hide</span>
									<ChevronDownIcon className="size-3.5 transition-transform duration-150 group-data-panel-open/matrices:rotate-180" />
								</span>
							</Collapsible.Trigger>
							<Collapsible.Panel>
								<div className="mt-3 grid gap-3 sm:grid-cols-2">
									<div className="bg-background space-y-2 rounded-lg border p-4">
										<p className="text-sm font-semibold">
											VMG-to-GAs, PEOs, PLOs Mapping Matrix
										</p>
										<p className="text-muted-foreground text-xs">
											Traces PEOs and PLOs back to JMCFI VMG and Graduate
											Attributes.
										</p>
										<Link
											href="/forms/manual/program_outcomes_matrix"
											className={buttonVariants({
												size: "sm",
												variant: "outline",
											})}
										>
											Open VMG–PLO Matrix
											<ExternalLinkIcon className="ml-1.5 size-3.5" />
										</Link>
									</div>
									<div className="bg-background space-y-2 rounded-lg border p-4">
										<p className="text-sm font-semibold">
											PLO-to-PEO Mapping Matrix
										</p>
										<p className="text-muted-foreground text-xs">
											Maps Program Learning Outcomes to Program Educational
											Objectives (H/M strength).
										</p>
										<Link
											href="/forms/manual/plo_peo_matrix"
											className={buttonVariants({
												size: "sm",
												variant: "outline",
											})}
										>
											Open PLO–PEO Matrix
											<ExternalLinkIcon className="ml-1.5 size-3.5" />
										</Link>
									</div>
								</div>
							</Collapsible.Panel>
						</Collapsible.Root>

						<div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
							<Button
								type="button"
								variant="outline"
								onClick={() => setActiveStepId("outcomes")}
							>
								<ArrowLeftIcon className="mr-1.5 size-4" />
								Previous: Program Outcomes (PLOs)
							</Button>
							<Button
								type="button"
								onClick={() => setActiveStepId("targets-rubrics")}
							>
								Continue to Target Setting &amp; Rubrics
								<ArrowRightIcon className="ml-1.5 size-4" />
							</Button>
						</div>
					</div>
				</div>
			</StepPanel>

			<StepPanel
				active={activeStepId === "targets-rubrics"}
				visited={visitedSteps.has("targets-rubrics")}
			>
				<div className="bg-card space-y-5 rounded-xl border p-5 shadow-xs">
					<div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
						<div className="space-y-1">
							<h3 className="text-base font-semibold">
								Step 3 — Target Setting (≥70%) &amp; Rubric Standards
							</h3>
							<p className="text-muted-foreground text-xs">
								Set year-level PLO and course CLO targets (≥70% institutional
								floor enforced) and open supporting rubric/portfolio standards
								if needed.
							</p>
						</div>
						<div className="flex flex-wrap items-center gap-2">
							<Link
								href="/forms/manual/rubric_test_bank_registry"
								className={buttonVariants({ size: "sm", variant: "outline" })}
							>
								Rubric &amp; Test Bank Registry
								<ExternalLinkIcon className="ml-1.5 size-3.5" />
							</Link>
							<Link
								href="/forms/manual/portfolio_roadmap"
								className={buttonVariants({ size: "sm", variant: "outline" })}
							>
								Portfolio Roadmap
								<ExternalLinkIcon className="ml-1.5 size-3.5" />
							</Link>
						</div>
					</div>

					<Fragment key={contextKey}>
						<TargetSettingMatrixForm />
					</Fragment>

					<div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
						<Button
							type="button"
							variant="outline"
							onClick={() => setActiveStepId("curriculum-map")}
						>
							<ArrowLeftIcon className="mr-1.5 size-4" />
							Previous: Curriculum Map &amp; Alignment
						</Button>
						<Button type="button" onClick={() => setActiveStepId("calendar")}>
							Continue to Assessment Calendar
							<ArrowRightIcon className="ml-1.5 size-4" />
						</Button>
					</div>
				</div>
			</StepPanel>

			<StepPanel
				active={activeStepId === "calendar"}
				visited={visitedSteps.has("calendar")}
			>
				<div className="bg-card space-y-5 rounded-xl border p-5 shadow-xs">
					<div className="space-y-1 border-b pb-4">
						<h3 className="text-base font-semibold">
							Step 4 — Assessment Calendar
						</h3>
						<p className="text-muted-foreground text-xs">
							Schedule term-by-term assessment activities and deadlines. Program
							Assessment Budget is managed at College/Dean level in College
							Validation &amp; Escalation.
						</p>
					</div>

					<Fragment key={contextKey}>
						<AssessmentCalendarForm />
					</Fragment>

					<div className="flex justify-start border-t pt-4">
						<Button
							type="button"
							variant="outline"
							onClick={() => setActiveStepId("targets-rubrics")}
						>
							<ArrowLeftIcon className="mr-1.5 size-4" />
							Previous: Target Setting &amp; Rubrics
						</Button>
					</div>
				</div>
			</StepPanel>
		</KioskShell>
	);
}
