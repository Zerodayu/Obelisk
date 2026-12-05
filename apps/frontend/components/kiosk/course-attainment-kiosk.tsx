"use client";

import { useAtomValue } from "jotai";
import { DownloadIcon, ExternalLinkIcon, RefreshCwIcon } from "lucide-react";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useState } from "react";

import { ActionTakenForm } from "@/components/forms/action-taken-form";
import { CarForm } from "@/components/forms/car-form";
import { ClassRecordUpload } from "@/components/forms/class-record-upload";
import { CloPloMapPanel } from "@/components/forms/clo-plo-map-panel";
import { CloSummaryForm } from "@/components/forms/clo-summary-form";
import { ContextRequired } from "@/components/forms/context-required";
import {
	type EvidenceGroupDef,
	KioskShell,
	type KioskStepDef,
	StepPanel,
	useVisitedSteps,
} from "@/components/kiosk/kiosk-shell";
import {
	getOrFetchCourseStatus,
	invalidateCourseStatus,
} from "@/components/kiosk/workflow-status-cache";
import { CloManagementPanel } from "@/components/outcomes/clo-management-panel";
import { Badge } from "@/components/reui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { toast, toastError } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api-client";
import {
	selectedClassSectionAtom,
	selectedClassSectionIdAtom,
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import { ingestStatusAtom } from "@/lib/store/atoms/ingest";
import { userAtom } from "@/lib/store/atoms/user";
import { listClos } from "@/server/actions/academic";
import { type AtRiskFlagRow, listAtRiskFlags } from "@/server/actions/at-risk";
import { listCloPloMaps } from "@/server/actions/plan";
import { generateCloSummary } from "@/server/actions/rollup";

const COURSE_EVIDENCE_GROUPS: EvidenceGroupDef[] = [
	{
		label: "Mid-Cycle & Surveys",
		items: [
			{
				code: "mid_cycle_attainment",
				title: "Mid-Cycle CLO Attainment Summary",
				href: "/forms/check/mid-cycle-attainment",
				description: "Optional mid-term cohort CLO check before finals.",
			},
			{
				code: "clo_achievement_survey",
				title: "CLO Achievement Survey",
				href: "/forms/manual/clo_achievement_survey",
				description: "Student self-assessment questionnaire on CLO mastery.",
			},
			{
				code: "clo_perception_survey",
				title: "CLO Perception Survey Tabulation",
				href: "/forms/check/clo-perception-survey",
				description:
					"Course-level student perception ratings vs direct scores.",
			},
			{
				code: "multi_section_clo_consolidation",
				title: "Multi-Section CLO Consolidation",
				href: "/forms/manual/multi_section_clo_consolidation",
				description:
					"Merge direct course report and perception results across sections.",
			},
			{
				code: "peer_observation",
				title: "Peer Observation Record",
				href: "/forms/check/peer-observation",
				description: "7-criterion peer teaching observation record.",
			},
		],
	},
	{
		label: "Practicum & Capstone",
		items: [
			{
				code: "ojt_supervisor_evaluation",
				title: "OJT / Internship Supervisor Evaluation",
				href: "/forms/manual/ojt_supervisor_evaluation",
				description: "Industry supervisor competency ratings for OJT courses.",
			},
			{
				code: "portfolio_assessment_record",
				title: "Portfolio Assessment Record",
				href: "/forms/check/portfolio-assessment",
				description: "Rubric-scored portfolio evidence aligned to CLOs.",
			},
			{
				code: "capstone_panel_evaluation",
				title: "Capstone Panel Evaluation",
				href: "/forms/check/capstone-panel",
				description:
					"Requires at least 2 faculty and 1 industry panelist before submit.",
			},
			{
				code: "ojt_satisfactory_summary",
				title: "Cohort OJT Satisfactory Rate Summary",
				href: "/forms/manual/ojt_satisfactory_summary",
				description: "Program-level summary of satisfactory OJT placements.",
			},
			{
				code: "exhibition_feedback",
				title: "Portfolio Exhibition Feedback",
				href: "/forms/check/exhibition-feedback",
				description: "Industry guest ratings (minimum 3 guests required).",
			},
		],
	},
];

interface CloSummaryMiniPayload {
	classSectionId: string;
	generatedAt: string;
	course: { code: string; title: string };
	sectionCode: string;
	program: { code: string; name: string };
	term: { schoolYear: string; semester: string };
	facultyName?: string | null;
	summary: {
		averagePct: number | null;
		level: string | null;
		belowCount: number;
		totalCount: number;
		cloAttainmentRatePct?: number | null;
		atRiskStudentsCount?: number | null;
		atRiskFlagsCount?: number | null;
	};
	rows: {
		cloCode: string;
		cloDescription?: string;
		ploCode?: string | null;
		weightedAvgPct: number | null;
		cloAttainmentRatePct?: number;
		level: string | null;
		status: string;
	}[];
}

export function CourseAttainmentKiosk() {
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const classSectionId = useAtomValue(selectedClassSectionIdAtom);
	const selectedSection = useAtomValue(selectedClassSectionAtom);
	const ingestStatus = useAtomValue(ingestStatusAtom);
	const user = useAtomValue(userAtom);

	const [activeStepId, setActiveStepId] = useState("verify-clos");
	const [step1Tab, setStep1Tab] = useState<"clos" | "map">("clos");
	const [step1VisitedMap, setStep1VisitedMap] = useState<Set<string>>(
		() => new Set(["clos"]),
	);
	const [step3Tab, setStep3Tab] = useState<"summary" | "car">("summary");
	const [step3VisitedMap, setStep3VisitedMap] = useState<Set<string>>(
		() => new Set(["summary"]),
	);

	const [checking, setChecking] = useState(false);
	const [cloCount, setCloCount] = useState<number | null>(null);
	const [mapCount, setMapCount] = useState<number | null>(null);
	const [hasComputationRun, setHasComputationRun] = useState(false);
	const [atRiskFlags, setAtRiskFlags] = useState<AtRiskFlagRow[]>([]);
	const [exportingPdf, setExportingPdf] = useState(false);

	const contextKey = `${programId}|${termId}|${classSectionId}`;
	const visitedSteps = useVisitedSteps(activeStepId, contextKey);

	useEffect(() => {
		setStep1VisitedMap(new Set(["clos"]));
		setStep3VisitedMap(new Set(["summary"]));
	}, [contextKey]);

	const cacheKey = `${classSectionId.trim()}|${selectedSection?.course.id ?? ""}|${
		selectedSection?.course.programId || programId.trim()
	}`;

	const checkPrerequisites = useCallback(
		async (forceRefresh = false) => {
			const sectionId = classSectionId.trim();
			if (!sectionId) {
				setCloCount(null);
				setMapCount(null);
				setHasComputationRun(false);
				setAtRiskFlags([]);
				return;
			}

			if (forceRefresh) invalidateCourseStatus(cacheKey);
			setChecking(true);
			try {
				const courseId = selectedSection?.course.id;
				const resolvedProgramId =
					selectedSection?.course.programId || programId.trim();

				const status = await getOrFetchCourseStatus(cacheKey, async () => {
					const [cloCheck, mapCheck, runCheck, flagsRes] = await Promise.all([
						courseId ? listClos(courseId) : Promise.resolve(null),
						resolvedProgramId && courseId
							? listCloPloMaps(resolvedProgramId, courseId)
							: Promise.resolve(null),
						api
							.get<{ classSectionId?: string; rows?: unknown[] }>(
								"/rollup/clo-attainment",
								{ query: { classSectionId: sectionId } },
							)
							.catch(() => null),
						listAtRiskFlags(sectionId).catch(() => null),
					]);

					return {
						cloCount: cloCheck?.ok ? cloCheck.data.length : null,
						mapCount: mapCheck?.ok ? mapCheck.data.length : null,
						hasComputationRun: Boolean(
							runCheck?.rows && runCheck.rows.length > 0,
						),
						atRiskFlags: flagsRes?.ok ? flagsRes.data : [],
					};
				});

				setCloCount(status.cloCount);
				setMapCount(status.mapCount);
				setHasComputationRun(status.hasComputationRun);
				setAtRiskFlags(status.atRiskFlags);
			} finally {
				setChecking(false);
			}
		},
		[cacheKey, classSectionId, programId, selectedSection],
	);

	useEffect(() => {
		void checkPrerequisites(false);
	}, [checkPrerequisites]);

	useEffect(() => {
		if (ingestStatus === "completed") {
			void checkPrerequisites(true);
		}
	}, [ingestStatus, checkPrerequisites]);

	const handleExportMiniReport = useCallback(async () => {
		const sectionId = classSectionId.trim();
		if (!sectionId || exportingPdf) return;
		// NOTE: open the tab before any await — after one, browsers block it as a popup; opens PDF instead of downloading.
		const tab = window.open("", "_blank");
		if (!tab) {
			toastError({
				title: "Pop-up blocked",
				description: "Allow pop-ups for this site to view the PDF.",
				scope: "workflow:clo-mini-report",
			});
			return;
		}
		setExportingPdf(true);
		try {
			const generated = await generateCloSummary({ classSectionId: sectionId });
			if (!generated.ok) {
				tab.close();
				toastError({
					title: "PDF export failed",
					description: generated.error,
					scope: "workflow:clo-mini-report",
				});
				return;
			}
			const payload = generated.data
				.payload as unknown as CloSummaryMiniPayload;
			const resolvedFacultyName =
				payload.facultyName ??
				(selectedSection?.id === payload.classSectionId
					? selectedSection.faculty?.name
					: undefined) ??
				selectedSection?.faculty?.name ??
				user?.name ??
				"Faculty";

			const [{ pdf }, { CourseAttainmentMiniReport }] = await Promise.all([
				import("@react-pdf/renderer"),
				import("@/components/pdf/course-attainment-mini-report"),
			]);

			const blob = await pdf(
				<CourseAttainmentMiniReport
					course={payload.course}
					sectionCode={payload.sectionCode}
					program={payload.program}
					term={payload.term}
					facultyName={resolvedFacultyName}
					summary={{
						averagePct: payload.summary.averagePct,
						level: payload.summary.level,
						belowCount: payload.summary.belowCount,
						totalCount: payload.summary.totalCount,
						cloAttainmentRatePct: payload.summary.cloAttainmentRatePct ?? null,
						atRiskStudentsCount: payload.summary.atRiskStudentsCount ?? null,
						atRiskFlagsCount: payload.summary.atRiskFlagsCount ?? null,
					}}
					atRiskCount={payload.summary.atRiskStudentsCount ?? 0}
					rows={payload.rows.map((row) => ({
						cloCode: row.cloCode,
						cloDescription: row.cloDescription ?? row.cloCode,
						mappedPlos: row.ploCode ? [row.ploCode] : [],
						weightedAvgPct: row.weightedAvgPct,
						cloAttainmentRatePct: row.cloAttainmentRatePct ?? null,
						level: row.level,
						status: row.status,
					}))}
					generatedAt={payload.generatedAt}
				/>,
			).toBlob();

			const url = URL.createObjectURL(blob);
			tab.location.href = url;
			// NOTE: the new tab still needs the URL — revoke later, not immediately.
			setTimeout(() => URL.revokeObjectURL(url), 60_000);
			toast.success({ title: "PDF opened", description: "Course Mini-Report" });
		} catch (error) {
			tab.close();
			toastError({
				title: "PDF export failed",
				description:
					error instanceof ApiError || error instanceof Error
						? error.message
						: "Could not build the PDF.",
				scope: "workflow:clo-mini-report",
			});
		} finally {
			setExportingPdf(false);
		}
	}, [classSectionId, exportingPdf, selectedSection, user?.name]);

	const uniqueAtRiskStudents = new Set(atRiskFlags.map((f) => f.studentId))
		.size;
	const totalAtRiskFlags = atRiskFlags.length;
	const hasSection = Boolean(classSectionId.trim());

	const steps: KioskStepDef[] = [
		{
			id: "verify-clos",
			title: "Verify CLOs & PLO Map",
			subtitle: "Confirm course outcomes & connections",
			status:
				hasSection && (cloCount ?? 0) > 0 && (mapCount ?? 0) > 0
					? "completed"
					: "ready",
			statusLabel: hasSection
				? `${cloCount ?? 0} CLOs · ${mapCount ?? 0} maps`
				: "Select section",
		},
		{
			id: "upload-record",
			title: "Upload Class Record",
			subtitle: "Download class record template or upload scores",
			status: hasComputationRun ? "completed" : "ready",
			statusLabel: hasComputationRun ? "Uploaded" : "Ready",
		},
		{
			id: "section-car",
			title: "Section Attainment & CAR",
			subtitle: "CLO Attainment Summary & Course Report",
			status: !hasSection
				? "locked"
				: hasComputationRun
					? "completed"
					: "locked",
			statusLabel: hasComputationRun
				? "Unlocked"
				: "Upload a class record in Step 2 to unlock",
			lockReason: !hasSection
				? "Select a class section in Academic Context above, then upload a class record in Step 2."
				: "This section does not have a saved computation run yet. Upload and save a class record in Step 2 to unlock Section Attainment Summary and Course Assessment Report.",
			unlockStepId: "upload-record",
		},
		{
			id: "at-risk",
			title: "At-Risk Remediation",
			subtitle: "Action-Taken Record for flagged students",
			status: !hasComputationRun
				? "locked"
				: totalAtRiskFlags > 0
					? "attention"
					: "completed",
			statusLabel: !hasComputationRun
				? "Upload in Step 2 first"
				: totalAtRiskFlags > 0
					? `${uniqueAtRiskStudents} students / ${totalAtRiskFlags} CLO flags`
					: "All clear",
			lockReason:
				"Upload and save a class record in Step 2 first so at-risk student flags can be computed.",
			unlockStepId: "upload-record",
		},
	];

	return (
		<KioskShell
			title="Course Attainment & Reporting"
			description="Follow steps 1 to 4 for your active class section: verify outcomes, upload your class record, file section attainment and Course Assessment Report, and document at-risk interventions."
			steps={steps}
			activeStepId={activeStepId}
			onStepChange={setActiveStepId}
			headerAction={
				<Button
					type="button"
					variant="outline"
					disabled={checking}
					onClick={() => void checkPrerequisites(true)}
				>
					<RefreshCwIcon
						className={`mr-1.5 size-3.5 ${checking ? "animate-spin" : ""}`}
					/>
					Refresh Status
				</Button>
			}
			evidenceTitle="Specialized Course Evidence"
			evidenceDescription="Optional mid-cycle, perception, peer observation, OJT, portfolio, and capstone compliance forms."
			evidenceGroups={COURSE_EVIDENCE_GROUPS}
			programId={programId}
			termId={termId}
		>
			<StepPanel
				active={activeStepId === "verify-clos"}
				visited={visitedSteps.has("verify-clos")}
			>
				<div className="bg-card space-y-5 rounded-xl border p-5 shadow-xs">
					<div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
						<div className="space-y-1">
							<h3 className="text-base font-semibold">
								Step 1 — Verify Course CLOs &amp; CLO–PLO Connections
							</h3>
							<p className="text-muted-foreground text-xs">
								Ensure your course CLOs have clear statements and PLO mappings
								before generating or uploading the class record workbook.
							</p>
						</div>
						<div className="flex flex-wrap items-center gap-2">
							<Button
								type="button"
								size="sm"
								variant={step1Tab === "clos" ? "default" : "outline"}
								onClick={() => {
									setStep1Tab("clos");
									setStep1VisitedMap((prev) => new Set([...prev, "clos"]));
								}}
							>
								Course CLOs{cloCount !== null ? ` (${cloCount})` : ""}
							</Button>
							<Button
								type="button"
								size="sm"
								variant={step1Tab === "map" ? "default" : "outline"}
								onClick={() => {
									setStep1Tab("map");
									setStep1VisitedMap((prev) => new Set([...prev, "map"]));
								}}
							>
								CLO–PLO Connections{mapCount !== null ? ` (${mapCount})` : ""}
							</Button>
							<Link
								href="/clo-management"
								className={buttonVariants({ size: "sm", variant: "ghost" })}
							>
								Full Page
								<ExternalLinkIcon className="ml-1.5 size-3.5" />
							</Link>
						</div>
					</div>

					<Fragment key={contextKey}>
						<StepPanel
							active={step1Tab === "clos"}
							visited={step1VisitedMap.has("clos")}
						>
							<CloManagementPanel />
						</StepPanel>
						<StepPanel
							active={step1Tab === "map"}
							visited={step1VisitedMap.has("map")}
						>
							{programId.trim() && termId.trim() ? (
								<CloPloMapPanel programId={programId} termId={termId} />
							) : (
								<ContextRequired scope="program-term" />
							)}
						</StepPanel>
					</Fragment>
				</div>
			</StepPanel>

			<StepPanel
				active={activeStepId === "upload-record"}
				visited={visitedSteps.has("upload-record")}
			>
				<div className="space-y-3">
					<ClassRecordUpload initialStep={1} />
				</div>
			</StepPanel>

			{hasComputationRun ? (
				<StepPanel
					active={activeStepId === "section-car"}
					visited={visitedSteps.has("section-car")}
				>
					<div className="bg-card space-y-5 rounded-xl border p-5 shadow-xs">
						<div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
							<div className="space-y-1">
								<div className="flex flex-wrap items-center gap-2">
									<h3 className="text-base font-semibold">
										Step 3 — Section Attainment &amp; Course Assessment Report
									</h3>
									<Badge variant="success-light" size="sm">
										Computation Run Active
									</Badge>
								</div>
								<p className="text-muted-foreground text-xs">
									Review computed per-CLO attainment, export the 1-page
									mini-report PDF, and submit your Course Assessment Report.
								</p>
							</div>
							<div className="flex flex-wrap items-center gap-2">
								<Button
									type="button"
									size="sm"
									variant={step3Tab === "summary" ? "default" : "outline"}
									onClick={() => {
										setStep3Tab("summary");
										setStep3VisitedMap((prev) => new Set([...prev, "summary"]));
									}}
								>
									CLO Attainment Summary
								</Button>
								<Button
									type="button"
									size="sm"
									variant={step3Tab === "car" ? "default" : "outline"}
									onClick={() => {
										setStep3Tab("car");
										setStep3VisitedMap((prev) => new Set([...prev, "car"]));
									}}
								>
									Course Assessment Report
								</Button>
								<Button
									type="button"
									size="sm"
									variant="outline"
									disabled={exportingPdf}
									onClick={() => void handleExportMiniReport()}
								>
									<DownloadIcon className="mr-1.5 size-3.5" />
									{exportingPdf ? "Exporting…" : "Export Mini-Report PDF"}
								</Button>
							</div>
						</div>

						<Fragment key={contextKey}>
							<StepPanel
								active={step3Tab === "summary"}
								visited={step3VisitedMap.has("summary")}
							>
								<CloSummaryForm />
							</StepPanel>
							<StepPanel
								active={step3Tab === "car"}
								visited={step3VisitedMap.has("car")}
							>
								<CarForm />
							</StepPanel>
						</Fragment>
					</div>
				</StepPanel>
			) : null}

			{hasComputationRun ? (
				<StepPanel
					active={activeStepId === "at-risk"}
					visited={visitedSteps.has("at-risk")}
				>
					<div className="bg-card space-y-5 rounded-xl border p-5 shadow-xs">
						<div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
							<div className="space-y-1">
								<div className="flex flex-wrap items-center gap-2">
									<h3 className="text-base font-semibold">
										Step 4 — At-Risk Student Remediation
									</h3>
									{totalAtRiskFlags > 0 ? (
										<Badge variant="warning-light" size="sm">
											{uniqueAtRiskStudents}{" "}
											{uniqueAtRiskStudents === 1 ? "student" : "students"} /{" "}
											{totalAtRiskFlags} CLO{" "}
											{totalAtRiskFlags === 1 ? "flag" : "flags"}
										</Badge>
									) : (
										<Badge variant="success-light" size="sm">
											No active at-risk flags
										</Badge>
									)}
								</div>
								<p className="text-muted-foreground text-xs">
									Select affected students and record the academic intervention.
									Flags clear once the submission completes approval.
								</p>
							</div>
							<Link
								href="/forms/cqi/action-taken"
								className={buttonVariants({ size: "sm", variant: "outline" })}
							>
								Open Dedicated Screen
								<ExternalLinkIcon className="ml-1.5 size-3.5" />
							</Link>
						</div>

						<Fragment key={contextKey}>
							<ActionTakenForm />
						</Fragment>
					</div>
				</StepPanel>
			) : null}
		</KioskShell>
	);
}
